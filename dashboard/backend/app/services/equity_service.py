from __future__ import annotations

from typing import Any, Dict, List

import pandas as pd

from app.ingestion.equity_reader import EquityReader


class EquityService:
    """
    Provides equity curve data for the dashboard.

    The equity CSV often contains duplicate rows at the same timestamp because
    multiple symbols close simultaneously and each appends a row.  The
    deduplication strategy is: keep the LAST row per timestamp (the bot writes
    in chronological order so the last write at each timestamp is the most
    up-to-date figure).
    """

    def __init__(self) -> None:
        self.reader = EquityReader()

    def get_equity_dataframe(self) -> pd.DataFrame:
        return self.reader.load()

    def get_equity_summary(self) -> Dict[str, Any]:
        """
        Return the full equity curve plus scalar summary metrics.

        Response shape
        --------------
        {
            "last_timestamp":  str | None,
            "last_equity":     float | None,
            "start_equity":    float | None,
            "total_pnl":       float | None,   # last - start
            "max_equity":      float | None,
            "min_equity":      float | None,
            "max_drawdown":    float | None,   # peak-to-trough absolute drop
            "points":          int,             # number of curve points
            "curve": [
                {"timestamp": str, "equity": float},
                ...
            ]
        }
        """
        raw = self.get_equity_dataframe()

        if raw.empty:
            return _empty_summary()

        df = _deduplicate(raw)

        curve = _build_curve(df)
        equities = df["equity"].dropna()

        if equities.empty:
            return _empty_summary()

        start_eq = float(equities.iloc[0])
        last_eq  = float(equities.iloc[-1])
        max_eq   = float(equities.max())
        min_eq   = float(equities.min())

        # Peak-to-trough max drawdown (absolute USD)
        running_peak = equities.cummax()
        drawdown_series = running_peak - equities
        max_dd = float(drawdown_series.max())

        return {
            "last_timestamp": str(df["timestamp_utc"].iloc[-1]),
            "last_equity":    last_eq,
            "start_equity":   start_eq,
            "total_pnl":      round(last_eq - start_eq, 4),
            "max_equity":     max_eq,
            "min_equity":     min_eq,
            "max_drawdown":   max_dd,
            "points":         len(df),
            "curve":          curve,
        }

    def get_curve_only(self) -> List[Dict[str, Any]]:
        """Lightweight helper — returns only the curve list."""
        raw = self.get_equity_dataframe()
        if raw.empty:
            return []
        return _build_curve(_deduplicate(raw))


# ---------------------------------------------------------------------------
# Module-level helpers (no state)
# ---------------------------------------------------------------------------

def _deduplicate(df: pd.DataFrame) -> pd.DataFrame:
    """
    Keep the last row per UTC timestamp, sort chronologically.

    The equity CSV is append-only; when two symbols close at the same bar the
    bot appends two rows at the same timestamp.  The last one written is the
    authoritative portfolio total.
    """
    return (
        df.sort_values("timestamp_utc")
          .drop_duplicates(subset=["timestamp_utc"], keep="last")
          .reset_index(drop=True)
    )


def _build_curve(df: pd.DataFrame) -> List[Dict[str, Any]]:
    curve: List[Dict[str, Any]] = []
    for _, row in df.iterrows():
        eq = _safe_float(row.get("equity"))
        if eq is None:
            continue
        curve.append({
            "timestamp": str(row["timestamp_utc"]),
            "equity":    eq,
        })
    return curve


def _empty_summary() -> Dict[str, Any]:
    return {
        "last_timestamp": None,
        "last_equity":    None,
        "start_equity":   None,
        "total_pnl":      None,
        "max_equity":     None,
        "min_equity":     None,
        "max_drawdown":   None,
        "points":         0,
        "curve":          [],
    }


def _safe_float(value: Any) -> float | None:
    try:
        if pd.isna(value):
            return None
    except (TypeError, ValueError):
        pass
    try:
        return float(value)
    except (TypeError, ValueError):
        return None