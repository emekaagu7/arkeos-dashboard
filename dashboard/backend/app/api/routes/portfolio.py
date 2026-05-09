from __future__ import annotations

from fastapi import APIRouter, HTTPException

from app.services.portfolio_service import PortfolioService

router = APIRouter()
_service = PortfolioService()


@router.get("/portfolio")
def get_portfolio() -> dict:
    """
    Return portfolio-level stats, equity curve, all trades, and per-symbol breakdown.

    This endpoint is called once on page load and again whenever the user
    hits Refresh.  It does NOT depend on a symbol selection — it always
    returns the full cross-symbol picture.

    Response shape: see PortfolioService.build_portfolio() docstring.

    HTTP errors
    -----------
    404  Source file not found (live_klien directory misconfigured).
    500  Unexpected error during assembly.
    """
    try:
        return _service.build_portfolio()
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Portfolio build failed: {exc}",
        ) from exc
