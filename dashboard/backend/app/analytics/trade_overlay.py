from __future__ import annotations

from typing import Any, Dict, List

import pandas as pd


def build_trade_overlays(trades_df: pd.DataFrame) -> List[Dict[str, Any]]:
    """
    Convert normalized trades dataframe into frontend-ready overlay payloads.

    Frontend drawing contract:
    - entry line/marker if entry timestamp + entry price exist
    - SL line/risk box if sl exists
    - TP line/reward box if tp exists
    - exit marker if exit timestamp + exit price exist
    """
    if trades_df.empty:
        return []

    overlays: List[Dict[str, Any]] = []

    for _, row in trades_df.sort_values("entry_time_utc").iterrows():
        entry_ts = _safe_timestamp(row.get("entry_time_utc"))
        entry_price = _safe_float(row.get("entry_price"))
        side = _safe_str(row.get("side"))

        if entry_ts is None or entry_price is None:
            continue

        overlay = {
            "entry": {
                "timestamp": entry_ts,
                "price": entry_price,
                "side": side,
            },
            "exit": {
                "timestamp": _safe_timestamp(row.get("exit_time_utc")),
                "price": _safe_float(row.get("exit_price")),
            },
            "risk": {
                "sl": _safe_float(row.get("sl_initial")),
                "tp": _safe_float(row.get("tp_trigger")),
            },
            "performance": {
                "roe_usd": _safe_float(row.get("roe_usd")),
                "roe_pct": _safe_float(row.get("roe_pct")),
            },
            "hover": {
                "symbol": _safe_str(row.get("symbol")),
                "timeframe": _safe_str(row.get("timeframe")),
                "side": side,
                "entry_price": entry_price,
                "exit_price": _safe_float(row.get("exit_price")),
                "sl": _safe_float(row.get("sl_initial")),
                "tp": _safe_float(row.get("tp_trigger")),
                "roe_usd": _safe_float(row.get("roe_usd")),
                "roe_pct": _safe_float(row.get("roe_pct")),
                "strategy_tag": _safe_str(row.get("Strategy Tag")),
                "regime": _safe_str(row.get("Regime")),
                "vp_context": _safe_str(row.get("VP Context")),
                "va_position": _safe_str(row.get("VA Position")),
                "profile_shape": _safe_str(row.get("Profile Shape")),
                "ml_poc_position": _safe_str(row.get("ML POC Position")),
                "atom_hmm": _safe_float(row.get("Atom HMM")),
                "atom_rv": _safe_float(row.get("Atom RV")),
                "atom_vp": _safe_float(row.get("Atom VP")),
                "atom_vp_ext": _safe_float(row.get("Atom VP Ext")),
                "atom_mow": _safe_float(row.get("Atom MOW")),
                "atom_liq": _safe_float(row.get("Atom Liq")),
                "atom_css": _safe_float(row.get("Atom CSS")),
            },
        }

        overlays.append(overlay)

    return overlays


def _safe_timestamp(value: Any) -> str | None:
    if pd.isna(value):
        return None
    return str(value)


def _safe_str(value: Any) -> str | None:
    if pd.isna(value):
        return None
    return str(value)


def _safe_float(value: Any) -> float | None:
    if pd.isna(value):
        return None
    try:
        return float(value)
    except Exception:
        return None