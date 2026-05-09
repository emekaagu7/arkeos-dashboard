from __future__ import annotations

from fastapi import APIRouter

from app.core.paths import get_project_paths

router = APIRouter()


@router.get("/symbols")
def get_symbols() -> dict:
    """
    Discover available symbols from enhancement log filenames.
    Example:
        enhancement_logs_SOLUSDT_5m.csv -> SOLUSDT
    """
    live_dir = get_project_paths().live_klien_dir
    symbols = set()

    for path in live_dir.glob("enhancement_logs_*.csv"):
        name = path.stem  # enhancement_logs_SOLUSDT_5m
        suffix = name.replace("enhancement_logs_", "", 1)
        parts = suffix.split("_")
        if parts:
            symbols.add(parts[0].upper())

    return {
        "symbols": sorted(symbols),
        "count": len(symbols),
    }