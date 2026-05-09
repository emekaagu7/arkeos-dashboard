from __future__ import annotations

from fastapi import APIRouter, HTTPException, Query

from app.services.intelligence_service import IntelligenceService

router = APIRouter()
service = IntelligenceService()


@router.get("/intelligence/snapshot")
def get_intelligence_snapshot() -> dict:
    try:
        return service.get_snapshot()
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Intelligence snapshot failed: {exc}") from exc


@router.get("/intelligence/events")
def get_intelligence_events(limit: int = Query(100, ge=1, le=500)) -> dict:
    try:
        return service.get_events(limit=limit)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Intelligence events failed: {exc}") from exc


@router.get("/intelligence/trade-health")
def get_intelligence_trade_health() -> dict:
    try:
        return service.get_trade_health()
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Intelligence trade health failed: {exc}") from exc


@router.get("/intelligence/research-queue")
def get_intelligence_research_queue() -> dict:
    try:
        return service.get_research_queue()
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Intelligence research queue failed: {exc}") from exc


@router.get("/intelligence/symbol/{symbol}")
def get_intelligence_symbol(symbol: str) -> dict:
    try:
        return service.get_symbol(symbol)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Intelligence symbol read failed: {exc}") from exc


@router.get("/intelligence/context/{symbol}")
def get_intelligence_context(symbol: str) -> dict:
    try:
        return service.get_context_lookup(symbol)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Intelligence context lookup failed: {exc}") from exc


@router.get("/intelligence/health")
def get_intelligence_health() -> dict:
    try:
        return service.get_health_summary()
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Intelligence health failed: {exc}") from exc
