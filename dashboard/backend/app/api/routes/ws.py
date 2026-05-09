from __future__ import annotations

import asyncio
import json
import logging
import time
from typing import Any, Dict

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

log = logging.getLogger(__name__)

router = APIRouter()


# ---------------------------------------------------------------------------
# Connection manager
# ---------------------------------------------------------------------------

class ConnectionManager:
    """Thread-safe (async) collection of active WebSocket connections."""

    def __init__(self) -> None:
        self._connections: list[WebSocket] = []

    async def connect(self, ws: WebSocket) -> None:
        await ws.accept()
        self._connections.append(ws)
        log.debug("WS connect — %d active", len(self._connections))

    def disconnect(self, ws: WebSocket) -> None:
        try:
            self._connections.remove(ws)
        except ValueError:
            pass
        log.debug("WS disconnect — %d active", len(self._connections))

    async def broadcast(self, payload: Dict[str, Any]) -> None:
        dead: list[WebSocket] = []
        for ws in list(self._connections):
            try:
                await ws.send_json(payload)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(ws)

    @property
    def count(self) -> int:
        return len(self._connections)


manager = ConnectionManager()


# ---------------------------------------------------------------------------
# Background pulse broadcaster
# ---------------------------------------------------------------------------

PULSE_INTERVAL_S = 15  # seconds between pushes

async def pulse_broadcaster() -> None:
    """
    Background task: every PULSE_INTERVAL_S seconds, collect a lightweight
    snapshot of portfolio + market state and broadcast it to all connected
    WebSocket clients as a 'pulse' message.

    Imports are done lazily inside the coroutine to avoid circular deps
    at module load time.
    """
    from app.services.portfolio_service import PortfolioService
    from app.services.market_service    import MarketService

    portfolio_svc = PortfolioService()
    market_svc    = MarketService()

    log.info("pulse_broadcaster started (interval=%ds)", PULSE_INTERVAL_S)

    while True:
        await asyncio.sleep(PULSE_INTERVAL_S)

        if manager.count == 0:
            continue  # no clients — skip expensive reads

        try:
            payload = await _build_pulse(portfolio_svc, market_svc)
            await manager.broadcast(payload)
            log.debug("Pulse broadcast → %d client(s)", manager.count)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            log.warning("pulse_broadcaster error (skipping tick): %s", exc)


async def _build_pulse(
    portfolio_svc: "PortfolioService",
    market_svc:    "MarketService",
) -> Dict[str, Any]:
    """Assemble a lightweight pulse dict from sync services via thread pool."""

    def _read_portfolio() -> Dict[str, Any]:
        try:
            data = portfolio_svc.build_portfolio()
            return {
                "equity":      data.get("equity"),
                "pnl_usd":     data.get("pnl_usd"),
                "win_rate":    data.get("win_rate"),
                "total_trades": data.get("total_trades"),
            }
        except Exception:
            return {}

    def _read_ticker() -> Dict[str, Any]:
        try:
            ticker = market_svc.get_24h_ticker()
            result: Dict[str, Any] = {}
            for item in ticker:
                result[item["symbol"]] = {
                    "price":      item.get("lastPrice"),
                    "change_pct": item.get("priceChangePercent"),
                }
            return result
        except Exception:
            return {}

    portfolio_data, ticker_data = await asyncio.gather(
        asyncio.to_thread(_read_portfolio),
        asyncio.to_thread(_read_ticker),
    )

    return {
        "type":      "pulse",
        "ts":        time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "portfolio": portfolio_data,
        "ticker":    ticker_data,
    }


# ---------------------------------------------------------------------------
# WebSocket endpoint
# ---------------------------------------------------------------------------

@router.websocket("/ws/pulse")
async def pulse_endpoint(websocket: WebSocket) -> None:
    """
    Real-time pulse feed.
    Sends an immediate handshake on connect, then relies on the background
    broadcaster for periodic updates.
    """
    await manager.connect(websocket)
    # Send an immediate handshake so the client knows it is connected
    try:
        await websocket.send_json({
            "type": "connected",
            "ts":   time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            "msg":  "Arkeos pulse stream active",
        })
    except Exception:
        manager.disconnect(websocket)
        return

    try:
        # Keep the connection alive — client may send pings; we just discard them
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(websocket)
    except Exception:
        manager.disconnect(websocket)
