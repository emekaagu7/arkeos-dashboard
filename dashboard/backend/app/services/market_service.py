from __future__ import annotations

from time import monotonic
from typing import Any, Dict, NamedTuple

import pandas as pd

from app.analytics.ema import add_ema_columns
from app.analytics.volume_profile_engine import RollingVolumeProfileEngine
from app.core.paths import get_project_paths
from app.ingestion.binance_client import BinanceKlinesClient


class MarketFetchResult(NamedTuple):
    """One klines fetch: JSON-ready package plus the full OHLCV+EMA frame (warmup+visible)."""

    market_package: Dict[str, Any]
    candles_df: pd.DataFrame


class MarketService:
    """
    Provides chart-ready market data for one symbol/timeframe.
    """

    def __init__(self) -> None:
        self.client = BinanceKlinesClient()
        self.paths = get_project_paths()
        self.vp_engine = RollingVolumeProfileEngine(self.paths.reports_root)
        self._ticker_cache: Dict[str, Any] | None = None
        self._ticker_cache_ts: float = 0.0
        self._klines_cache: dict[tuple[str, str, int], dict[str, Any]] = {}

    def get_market_package(
        self,
        symbol: str,
        interval: str = "15m",
        visible_bars: int = 96,
        warmup_bars: int = 80,
    ) -> MarketFetchResult:
        """
        Single fetch: chart-ready ``market_package`` plus the full candle DataFrame.

        ``candles_df`` includes warmup+visible bars (with EMA columns). Use it for
        atom/candle alignment instead of calling ``fetch_klines`` again.

        visible_bars:
            bars to display on the chart
        warmup_bars:
            extra bars fetched for EMA stabilization
        """
        total_bars = visible_bars + warmup_bars
        candles = self.client.fetch_klines(
            symbol=symbol,
            interval=interval,
            limit=total_bars,
        )

        candles = add_ema_columns(candles, price_col="close", spans=(12, 21))

        if interval != "15m":
            vp = None
        else:
            vp = self.vp_engine.build_profile(candles)

        visible = candles.tail(visible_bars).copy()

        package: Dict[str, Any] = {
            "symbol": symbol.upper(),
            "interval": interval,
            "visible_bars": visible_bars,
            "warmup_bars": warmup_bars,
            "candles": visible.to_dict(orient="records"),
            "volume_profile_24h": vp,
            "last_close": float(visible["close"].iloc[-1]),
            "last_open_time": str(visible["open_time_utc"].iloc[-1]),
        }
        return MarketFetchResult(market_package=package, candles_df=candles.copy())

    def get_24h_ticker(self, symbols: list[str], ttl_seconds: int = 8) -> list[dict]:
        """
        Cached 24h ticker data for multiple symbols.
        """
        key = ",".join(sorted(s.upper() for s in symbols))
        now = monotonic()
        if (
            self._ticker_cache is not None
            and self._ticker_cache.get("key") == key
            and now - self._ticker_cache_ts <= ttl_seconds
        ):
            return self._ticker_cache["rows"]

        rows = self.client.fetch_24hr_ticker(symbols)
        normalized: list[dict] = []
        for row in rows:
            try:
                normalized.append(
                    {
                        "symbol": str(row["symbol"]).upper(),
                        "lastPrice": float(row["lastPrice"]),
                        "priceChangePercent": float(row["priceChangePercent"]),
                    }
                )
            except Exception:
                continue

        self._ticker_cache = {"key": key, "rows": normalized}
        self._ticker_cache_ts = now
        return normalized

    def get_klines_close_series(
        self,
        symbol: str,
        interval: str = "5m",
        limit: int = 80,
        ttl_seconds: int = 12,
    ) -> dict[str, Any]:
        """
        Cached close-only kline series for lightweight landing charts.
        """
        cache_key = (symbol.upper(), interval, int(limit))
        now = monotonic()
        cached = self._klines_cache.get(cache_key)
        if cached is not None and now - float(cached["ts"]) <= ttl_seconds:
            return cached["data"]

        df = self.client.fetch_klines(symbol=symbol, interval=interval, limit=limit)
        closes = [float(v) for v in df["close"].tolist()]
        data = {
            "symbol": symbol.upper(),
            "interval": interval,
            "limit": int(limit),
            "closes": closes,
        }
        self._klines_cache[cache_key] = {"ts": now, "data": data}
        return data