from __future__ import annotations

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.services.ema_strategy_service import EmaStrategyService

router = APIRouter()
_service = EmaStrategyService()


class ManualActionRequest(BaseModel):
    action_type: str
    symbol: str | None = None
    timeframe: str | None = None
    reason: str = ""
    requested_by: str = "dashboard"


@router.get("/ema-strategy/active-positions")
def get_active_positions() -> dict:
    """
    Return the canonical live EMA-strategy active-position snapshot.

    The endpoint is deliberately read-only. Manual controls should use a
    separate auditable action queue so observation and execution stay cleanly
    separated.
    """
    try:
        return _service.get_active_positions()
    except ValueError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"EMA strategy state read failed: {exc}",
        ) from exc


@router.get("/ema-strategy/manual-actions")
def get_manual_actions() -> dict:
    try:
        return _service.get_manual_actions()
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Manual action queue read failed: {exc}",
        ) from exc


@router.post("/ema-strategy/manual-actions")
def enqueue_manual_action(payload: ManualActionRequest) -> dict:
    try:
        action = _service.enqueue_manual_action(
            action_type=payload.action_type,
            symbol=payload.symbol,
            timeframe=payload.timeframe,
            reason=payload.reason,
            requested_by=payload.requested_by,
        )
        return {"status": "queued", "action": action}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Manual action enqueue failed: {exc}",
        ) from exc
