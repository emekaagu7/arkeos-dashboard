from __future__ import annotations

from fastapi import APIRouter, HTTPException

from app.services.news_service import NewsService

router = APIRouter()
service = NewsService()


@router.get("/news/summary")
def get_news_summary() -> dict:
    try:
        return service.get_summary()
    except FileNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=500, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"News summary failed: {e}")


@router.get("/news/health")
def get_news_health() -> dict:
    return service.get_health()
