from __future__ import annotations

from fastapi import APIRouter, HTTPException, Query

from app.services.symbol_snapshot_service import SymbolSnapshotService

router = APIRouter()
service = SymbolSnapshotService()


@router.get("/snapshot/{symbol}")
def get_symbol_snapshot(
    symbol: str,
    interval: str = Query(default="15m"),
    visible_bars: int = Query(default=250, ge=20, le=500),
    warmup_bars: int = Query(default=120, ge=0, le=500),
) -> dict:
    try:
        return service.build_snapshot(
            symbol=symbol.upper(),
            interval=interval,
            visible_bars=visible_bars,
            warmup_bars=warmup_bars,
        )
    except FileNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Snapshot build failed: {e}")