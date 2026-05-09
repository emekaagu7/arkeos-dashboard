from __future__ import annotations

from typing import Any, Dict, List, Optional

import pandas as pd

from app.ingestion.metrics_reader import MetricsReader
from app.ingestion.equity_reader import EquityReader
from app.services.equity_service import EquityService, _deduplicate


class PortfolioService:
    """
    Assemble the complete portfolio payload consumed by the dashboard header,
    equity curve, per-symbol stat cards, and trade log table.

    This service reads three files:
        metrics_portfolio.csv  — cumulative portfolio snapshots
        metrics_symbol.csv     — cumulative per-symbol snapshots
        trades_live.csv        — master closed-trade log (all symbols)
        portfolio_equity_curve.csv — point-in-time equity curve

    All heavy lifting (deduplication, type coercion, timestamp normalisation)
    is delegated to MetricsReader and EquityService.
    """

    def __init__(self) -> None:
        self.metrics_reader  = MetricsReader()
        self.equity_service  = EquityService()

    def build_portfolio(self) -> Dict[str, Any]:
        """
        Return the full portfolio payload.

        Response shape
        --------------
        {
            // ── Portfolio-level header stats ──────────────────────────
            "total_trades":   int,
            "wins":           int,
            "win_rate":       float,          // %
            "pnl_usd":        float,
            "roe_pct":        float,
            "max_dd_usd":     float,
            "ulcer_index":    float,
            "sharpe_ratio":   float,
            "equity":         float,          // current equity

            // ── Equity curve ──────────────────────────────────────────
            "equity_curve": [
                {"timestamp": str, "equity": float},
                ...
            ],

            // ── All closed trades (chronological) ─────────────────────
            "trades": [
                {
                    "symbol":           str,
                    "timeframe":        str,
                    "side":             str,           // "Long" | "Short"
                    "entry_time":       str,           // ISO UTC
                    "exit_time":        str | null,
                    "entry_price":      float,
                    "exit_price":       float | null,
                    "exit_reason":      str | null,    // "SL" | "TP_ROE_Full" | "TRAIL_SL" …
                    "sl":               float | null,
                    "tp":               float | null,
                    "bars_held":        int | null,
                    "margin_usd":       float | null,
                    "roe_usd":          float,
                    "roe_pct":          float,
                    "strategy_tag":     str | null,
                    "regime":           str | null,
                    "vp_context":       str | null,
                    "va_position":      str | null,
                    "profile_shape":    str | null,
                    "ml_poc_position":  str | null,
                    "confluence_grade": str | null,
                    "ema_quality":      str | null,
                    "vol_regime":       str | null,
                    "vol_state":        str | null,
                    "atom_hmm":         float | null,
                    "atom_rv":          float | null,
                    "atom_vp":          float | null,
                    "atom_vp_ext":      float | null,
                    "atom_mow":         float | null,
                    "atom_liq":         float | null,
                    "atom_css":         float | null,
                },
                ...
            ],

            // ── Per-symbol breakdown ───────────────────────────────────
            "by_symbol": {
                "ETHUSDT": {
                    "trades":    int,
                    "wins":      int,
                    "win_rate":  float,
                    "pnl_usd":   float,
                    "roe_pct":   float,
                    "max_dd_usd": float,
                    "equity":    float,
                },
                ...
            }
        }
        """
        portfolio_row  = self._latest_portfolio_row()
        symbol_rows    = self._latest_symbol_rows()
        trades         = self._all_trades()
        equity_curve   = self.equity_service.get_curve_only()

        return {
            # header stats
            "total_trades":  _int(portfolio_row.get("trades")),
            "wins":          _int(portfolio_row.get("wins")),
            "win_rate":      _float(portfolio_row.get("win_pct")),
            "pnl_usd":       _float(portfolio_row.get("pnl_usd")),
            "roe_pct":       _float(portfolio_row.get("roe_pct")),
            "max_dd_usd":    _float(portfolio_row.get("max_dd_usd")),
            "ulcer_index":   _float(portfolio_row.get("ulcer_index")),
            "sharpe_ratio":  _float(portfolio_row.get("sharpe_ratio")),
            "equity":        _float(portfolio_row.get("equity")),
            # curve
            "equity_curve":  equity_curve,
            # trades
            "trades":        trades,
            # per-symbol
            "by_symbol":     symbol_rows,
        }

    # ------------------------------------------------------------------
    # Private — data assembly
    # ------------------------------------------------------------------

    def _latest_portfolio_row(self) -> Dict[str, Any]:
        """Return the most recent deduplicated portfolio metrics row."""
        try:
            df = self.metrics_reader.load_portfolio_metrics()
        except FileNotFoundError:
            return {}

        if df.empty:
            return {}

        row = df.sort_values("timestamp_utc").iloc[-1]
        return row.to_dict()

    def _latest_symbol_rows(self) -> Dict[str, Dict[str, Any]]:
        """Return a dict keyed by symbol with the latest metrics per symbol."""
        try:
            df = self.metrics_reader.load_symbol_metrics()
        except FileNotFoundError:
            return {}

        if df.empty:
            return {}

        result: Dict[str, Dict[str, Any]] = {}
        for _, row in df.iterrows():
            symbol = str(row.get("symbol", "UNKNOWN")).upper()
            result[symbol] = {
                "trades":    _int(row.get("trades")),
                "wins":      _int(row.get("wins")),
                "win_rate":  _float(row.get("win_pct")),
                "pnl_usd":   _float(row.get("pnl_usd")),
                "roe_pct":   _float(row.get("roe_pct")),
                "max_dd_usd": _float(row.get("max_dd_usd")),
                "equity":    _float(row.get("equity")),
            }
        return result

    def _all_trades(self) -> List[Dict[str, Any]]:
        """Return serialised list of all closed trades, chronological."""
        try:
            df = self.metrics_reader.load_all_trades()
        except FileNotFoundError:
            return []

        if df.empty:
            return []

        trades: List[Dict[str, Any]] = []
        for _, row in df.iterrows():
            trades.append({
                "symbol":           _str(row.get("symbol")),
                "timeframe":        _str(row.get("timeframe")),
                "side":             _str(row.get("side")),
                "entry_time":       _ts(row.get("entry_time_utc")),
                "exit_time":        _ts(row.get("exit_time_utc")),
                "entry_price":      _float(row.get("entry_price")),
                "exit_price":       _float(row.get("exit_price")),
                "exit_reason":      _str(row.get("exit_reason")),
                "sl":               _float(row.get("sl_initial")),
                "tp":               _float(row.get("tp_trigger")),
                "bars_held":        _int(row.get("bars_held")),
                "margin_usd":       _float(row.get("margin_usd")),
                "roe_usd":          _float(row.get("roe_usd")),
                "roe_pct":          _float(row.get("roe_pct")),
                "strategy_tag":     _str(row.get("strategy_tag")),
                "regime":           _str(row.get("regime")),
                "vp_context":       _str(row.get("vp_context")),
                "va_position":      _str(row.get("va_position")),
                "profile_shape":    _str(row.get("profile_shape")),
                "ml_poc_position":  _str(row.get("ml_poc_position")),
                "confluence_grade": _str(row.get("confluence_grade")),
                "ema_quality":      _str(row.get("ema_quality")),
                "trading_session":  _str(row.get("trading_session")) or _str(row.get("Trading Session")),
                "vol_regime":       _str(row.get("vol_regime")),
                "vol_state":        _str(row.get("vol_state")),
                "atom_hmm":         _float(row.get("atom_hmm")),
                "atom_rv":          _float(row.get("atom_rv")),
                "atom_vp":          _float(row.get("atom_vp")),
                "atom_vp_ext":      _float(row.get("atom_vp_ext")),
                "atom_mow":         _float(row.get("atom_mow")),
                "atom_liq":         _float(row.get("atom_liq")),
                "atom_css":         _float(row.get("atom_css")),
            })
        return trades


# ---------------------------------------------------------------------------
# Scalar coercion helpers
# ---------------------------------------------------------------------------

def _float(value: Any) -> Optional[float]:
    try:
        if pd.isna(value):
            return None
    except (TypeError, ValueError):
        pass
    try:
        return round(float(value), 4)
    except (TypeError, ValueError):
        return None


def _int(value: Any) -> Optional[int]:
    try:
        if pd.isna(value):
            return None
    except (TypeError, ValueError):
        pass
    try:
        return int(float(value))
    except (TypeError, ValueError):
        return None


def _str(value: Any) -> Optional[str]:
    try:
        if pd.isna(value):
            return None
    except (TypeError, ValueError):
        pass
    if value is None:
        return None
    s = str(value).strip()
    return s if s and s.lower() not in ("nan", "none", "nat") else None


def _ts(value: Any) -> Optional[str]:
    """Serialise a pandas Timestamp / datetime / NaT to ISO string."""
    try:
        if pd.isna(value):
            return None
    except (TypeError, ValueError):
        pass
    if value is None:
        return None
    return str(value)
