from __future__ import annotations

from fastapi import APIRouter, HTTPException, Query

from app.services.market_service import MarketService

router = APIRouter()
service = MarketService()


@router.get("/market/ticker")
def get_market_ticker(
    symbols: str = Query(default="BTCUSDT,ETHUSDT,SOLUSDT,BNBUSDT,RENDERUSDT,AVAXUSDT,DOGEUSDT"),
) -> dict:
    try:
        parsed = [s.strip().upper() for s in symbols.split(",") if s.strip()]
        if not parsed:
            raise ValueError("At least one symbol is required")
        rows = service.get_24h_ticker(parsed)
        return {"symbols": parsed, "count": len(rows), "items": rows}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Ticker fetch failed: {e}")


@router.get("/market/klines")
def get_market_klines(
    symbol: str = Query(default="SOLUSDT"),
    interval: str = Query(default="5m"),
    limit: int = Query(default=80, ge=20, le=300),
) -> dict:
    try:
        return service.get_klines_close_series(
            symbol=symbol.upper(),
            interval=interval,
            limit=limit,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Klines fetch failed: {e}")
