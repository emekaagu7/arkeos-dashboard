from __future__ import annotations

import asyncio
import logging
from contextlib import asynccontextmanager
from typing import AsyncGenerator

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes.health        import router as health_router
from app.api.routes.portfolio     import router as portfolio_router
from app.api.routes.snapshot      import router as snapshot_router
from app.api.routes.symbols       import router as symbols_router
from app.api.routes.fundamentals  import router as fundamentals_router
from app.api.routes.ws            import router as ws_router, pulse_broadcaster
from app.api.routes.market        import router as market_router
from app.api.routes.ema_strategy  import router as ema_strategy_router
from app.api.routes.news          import router as news_router
from app.api.routes.intelligence  import router as intelligence_router

log = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Lifespan — background tasks
# ---------------------------------------------------------------------------

@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    """
    Startup: launch the pulse broadcaster background task.
    Shutdown: cancel it cleanly.
    """
    log.info("Arkeos API starting up…")
    task = asyncio.create_task(pulse_broadcaster(), name="pulse_broadcaster")

    try:
        yield
    finally:
        log.info("Arkeos API shutting down…")
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            pass


# ---------------------------------------------------------------------------
# App factory
# ---------------------------------------------------------------------------

def create_app() -> FastAPI:
    app = FastAPI(
        title="Arkeos Dashboard API",
        version="0.3.0",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
        allow_origin_regex=r"^https://([a-zA-Z0-9-]+\.)*loca\.lt$",
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(health_router,        prefix="/api", tags=["health"])
    app.include_router(symbols_router,       prefix="/api", tags=["symbols"])
    app.include_router(snapshot_router,      prefix="/api", tags=["snapshot"])
    app.include_router(portfolio_router,     prefix="/api", tags=["portfolio"])
    app.include_router(fundamentals_router,  prefix="/api", tags=["fundamentals"])
    app.include_router(ws_router,            prefix="/api", tags=["websocket"])
    app.include_router(market_router,        prefix="/api", tags=["market"])
    app.include_router(ema_strategy_router,  prefix="/api", tags=["ema-strategy"])
    app.include_router(news_router,          prefix="/api", tags=["news"])
    app.include_router(intelligence_router,  prefix="/api", tags=["intelligence"])

    return app


app = create_app()
