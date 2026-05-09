from __future__ import annotations

from typing import List, Dict, Any

import pandas as pd

from app.analytics.trade_overlay import build_trade_overlays
from app.ingestion.trades_reader import TradesReader


class TradeService:
    def __init__(self) -> None:
        self.reader = TradesReader()

    def get_trade_dataframe(self, symbol: str, timeframe: str = "15m") -> pd.DataFrame:
        return self.reader.load_for_symbol(symbol, timeframe=timeframe)

    def get_trade_overlays(self, symbol: str, timeframe: str = "15m") -> List[Dict[str, Any]]:
        trades_df = self.get_trade_dataframe(symbol, timeframe=timeframe)
        return build_trade_overlays(trades_df)

    def get_trade_overlays_lookback(
        self,
        symbol: str,
        timeframe: str = "15m",
        lookback_days: int = 3,
    ) -> List[Dict[str, Any]]:
        trades_df = self.get_trade_dataframe(symbol, timeframe=timeframe)
        if trades_df.empty:
            return []

        if lookback_days > 0:
            cutoff = pd.Timestamp.utcnow() - pd.Timedelta(days=lookback_days)
            entry = pd.to_datetime(trades_df.get("entry_time_utc"), utc=True, errors="coerce")
            exit_ = pd.to_datetime(trades_df.get("exit_time_utc"), utc=True, errors="coerce")
            mask = (entry >= cutoff) | (exit_ >= cutoff)
            trades_df = trades_df.loc[mask].copy()

        return build_trade_overlays(trades_df)

    def get_trades_lookback(
        self,
        symbol: str,
        timeframe: str = "15m",
        lookback_days: int = 3,
    ) -> List[Dict[str, Any]]:
        trades_df = self.get_trade_dataframe(symbol, timeframe=timeframe)
        if trades_df.empty:
            return []

        if lookback_days > 0:
            cutoff = pd.Timestamp.utcnow() - pd.Timedelta(days=lookback_days)
            entry = pd.to_datetime(trades_df.get("entry_time_utc"), utc=True, errors="coerce")
            exit_ = pd.to_datetime(trades_df.get("exit_time_utc"), utc=True, errors="coerce")
            mask = (entry >= cutoff) | (exit_ >= cutoff)
            trades_df = trades_df.loc[mask].copy()

        trades_df = trades_df.sort_values("entry_time_utc").reset_index(drop=True)
        rows: List[Dict[str, Any]] = []
        for _, row in trades_df.iterrows():
            rows.append({
                "symbol": _s(row.get("symbol")),
                "timeframe": _s(row.get("timeframe")),
                "side": _s(row.get("side")),
                "entry_time": _s(row.get("entry_time_utc")),
                "exit_time": _s(row.get("exit_time_utc")),
                "entry_price": _f(row.get("entry_price")),
                "exit_price": _f(row.get("exit_price")),
                "exit_reason": _s(row.get("exit_reason")),
                "sl": _f(row.get("sl_initial")),
                "tp": _f(row.get("tp_trigger")),
                "bars_held": _i(row.get("bars_held")),
                "margin_usd": _f(row.get("margin_usd")),
                "roe_usd": _f(row.get("roe_usd")),
                "roe_pct": _f(row.get("roe_pct")),
                "strategy_tag": _s(row.get("Strategy Tag")),
                "regime": _s(row.get("Regime")),
                "vp_context": _s(row.get("VP Context")),
                "va_position": _s(row.get("VA Position")),
                "profile_shape": _s(row.get("Profile Shape")),
                "ml_poc_position": _s(row.get("ML POC Position")),
                "confluence_grade": _s(row.get("Confluence Grade")),
                "trading_session": _s(row.get("Trading Session")),
                "vol_regime": _s(row.get("Vol Regime")),
                "vol_state": _s(row.get("Vol State")),
                "atom_hmm": _f(row.get("Atom HMM")),
                "atom_rv": _f(row.get("Atom RV")),
                "atom_vp": _f(row.get("Atom VP")),
                "atom_vp_ext": _f(row.get("Atom VP Ext")),
                "atom_mow": _f(row.get("Atom MOW")),
                "atom_liq": _f(row.get("Atom Liq")),
                "atom_css": _f(row.get("Atom CSS")),
            })
        return rows


def _f(value: Any) -> float | None:
    if pd.isna(value):
        return None
    try:
        return float(value)
    except Exception:
        return None


def _i(value: Any) -> int | None:
    if pd.isna(value):
        return None
    try:
        return int(float(value))
    except Exception:
        return None


def _s(value: Any) -> str | None:
    if pd.isna(value):
        return None
    text = str(value).strip()
    return text if text else None