from __future__ import annotations

from typing import Any, Dict, List

import pandas as pd


ATOM_PANEL_MAP = {
    "energy": ["atom_hmm", "atom_rv"],
    "positioning": ["atom_vp", "atom_liq"],  # atom_vp_ext retired (near-zero IC, set to 0)
    "confirmation": ["atom_css", "atom_mow"],
}


def _series_payload(
    df: pd.DataFrame,
    col_base: str,
    timestamp_col: str = "timestamp_utc",
) -> List[Dict[str, Any]]:
    raw_col = col_base
    display_col = f"{col_base}_display"

    original_name = _to_original_atom_name(col_base)
    placeholder_col = f"{original_name}_is_placeholder"
    carry_col = f"{original_name}_is_carried_forward"

    payload = []
    for _, row in df.iterrows():
        payload.append(
            {
                "timestamp": str(row[timestamp_col]),
                "raw_value": _safe_float(row.get(raw_col)),
                "display_value": _safe_float(row.get(display_col)),
                "is_placeholder": bool(row.get(placeholder_col, False)),
                "is_carried_forward": bool(row.get(carry_col, False)),
            }
        )
    return payload


def _to_original_atom_name(col_base: str) -> str:
    reverse_map = {
        "atom_hmm": "Atom HMM",
        "atom_rv": "Atom RV",
        "atom_vp": "Atom VP",
        "atom_vp_ext": "Atom VP Ext",
        "atom_liq": "Atom Liq",
        "atom_css": "Atom CSS",
        "atom_mow": "Atom MOW",
    }
    return reverse_map[col_base]


def _safe_float(value: Any) -> float | None:
    if pd.isna(value):
        return None
    try:
        return float(value)
    except Exception:
        return None


def align_atoms_to_candles(
    atom_df: pd.DataFrame,
    candle_df: pd.DataFrame,
) -> pd.DataFrame:
    """
    Align atom values to 15m candle timestamps by taking the latest atom
    observation at or before each candle open time.

    This preserves native atom information while creating a clean 15m
    viewing series.
    """
    atoms = atom_df.copy().sort_values("timestamp_utc")
    candles = candle_df.copy().sort_values("open_time_utc")

    atoms = atoms.rename(columns={"timestamp_utc": "atom_timestamp_utc"})
    aligned = pd.merge_asof(
        candles,
        atoms,
        left_on="open_time_utc",
        right_on="atom_timestamp_utc",
        direction="backward",
    )
    return aligned


def build_atom_panels(
    atom_df: pd.DataFrame,
    candle_df: pd.DataFrame,
    *,
    display_candles: pd.DataFrame,
) -> Dict[str, Any]:
    """
    Build native + aligned atom payloads.

    ``candle_df`` is the full window (visible + warmup) used upstream for EMA/VP
    and reserved for future computation here. ``display_candles`` must be the
    visible slice only so ``aligned_15m_series`` matches the price panel x-range
    (same bar count as ``market_package["candles"]``).
    """
    if display_candles.empty:
        raise ValueError("display_candles must be non-empty")
    if not display_candles["open_time_utc"].isin(candle_df["open_time_utc"]).all():
        raise ValueError("display_candles must use open_time_utc values from candle_df")

    native_df = atom_df.copy().sort_values("timestamp_utc")
    # Keep native 5m mode bounded to the same time-horizon class as visible candles.
    # With 15m display bars, 3x gives roughly equivalent 5m coverage.
    native_window = max(len(display_candles) * 3, len(display_candles))
    native_df = native_df.tail(native_window)
    aligned_df = align_atoms_to_candles(atom_df, display_candles)

    panels: Dict[str, Any] = {}

    for panel_name, columns in ATOM_PANEL_MAP.items():
        native_payload = {
            col: _series_payload(native_df, col, timestamp_col="timestamp_utc")
            for col in columns
        }
        aligned_payload = {
            col: _series_payload(aligned_df, col, timestamp_col="open_time_utc")
            for col in columns
        }

        panels[panel_name] = {
            "native_series": native_payload,
            "aligned_15m_series": aligned_payload,
        }

    return panels