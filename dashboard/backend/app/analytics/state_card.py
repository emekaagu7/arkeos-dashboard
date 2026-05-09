from __future__ import annotations

from typing import Any, Dict

import pandas as pd


def build_state_card(atom_df: pd.DataFrame) -> Dict[str, Any]:
    """
    Build the latest-bar context snapshot from the most recent enhancement row.

    This payload is used by the frontend in two ways:
      1. Atom panel badges (hmm_regime, vol_state, liq_oi_trend, mo_bias,
         comp_regime, vp_context, nearest distances).
      2. Legacy state card display (will be removed from the UI in a later
         sprint, but the data remains available to avoid breaking existing
         frontend code during transition).

    All three new fields (liq_oi_trend, mo_bias, comp_regime) are present in
    the enhancement log and flow through EnhancementLogReader via
    CONTEXT_COLUMN_CANDIDATES in constants.py.
    """
    empty_snapshot: Dict[str, Any] = {
        # timing
        "last_update": None,
        # energy layer
        "hmm_regime":             None,
        "vol_regime":             None,
        "vol_state":              None,
        # structural bias layer
        "vp_context":             None,
        "va_position":            None,
        "ml_poc_position":        None,
        "profile_shape":          None,
        "nearest_short_dist_pct": None,
        "nearest_long_dist_pct":  None,
        # confirmation / flow layer  ← new fields
        "liq_oi_trend":           None,
        "mo_bias":                None,
        "comp_regime":            None,
        # atom scores at latest bar
        "atom_snapshot":          _empty_atom_snapshot(),
    }

    if atom_df.empty:
        return empty_snapshot

    latest: pd.Series = atom_df.sort_values("timestamp_utc").iloc[-1]

    return {
        # timing
        "last_update": str(latest.get("timestamp_utc")),
        # energy layer
        "hmm_regime":             _safe_str(latest.get("hmm_regime")),
        "vol_regime":             _safe_str(latest.get("vol_regime")),
        "vol_state":              _safe_str(latest.get("vol_state")),
        # structural bias layer
        "vp_context":             _safe_str(latest.get("vp_context")),
        "va_position":            _safe_str(latest.get("va_position")),
        "ml_poc_position":        _safe_str(latest.get("ml_poc_position")),
        "profile_shape":          _safe_str(latest.get("profile_shape")),
        "nearest_short_dist_pct": _safe_float(latest.get("nearest_short_dist_pct")),
        "nearest_long_dist_pct":  _safe_float(latest.get("nearest_long_dist_pct")),
        # confirmation / flow layer
        "liq_oi_trend":           _safe_str(latest.get("liq_oi_trend")),
        "mo_bias":                _safe_str(latest.get("mo_bias")),
        "comp_regime":            _safe_str(latest.get("comp_regime")),
        # atom scores
        "atom_snapshot": {
            "atom_hmm_display":    _safe_float(latest.get("atom_hmm_display")),
            "atom_rv_display":     _safe_float(latest.get("atom_rv_display")),
            "atom_vp_display":     _safe_float(latest.get("atom_vp_display")),
            "atom_vp_ext_display": _safe_float(latest.get("atom_vp_ext_display")),
            "atom_liq_display":    _safe_float(latest.get("atom_liq_display")),
            "atom_css_display":    _safe_float(latest.get("atom_css_display")),
            "atom_mow_display":    _safe_float(latest.get("atom_mow_display")),
        },
    }


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _empty_atom_snapshot() -> Dict[str, Any]:
    return {
        "atom_hmm_display":    None,
        "atom_rv_display":     None,
        "atom_vp_display":     None,
        "atom_vp_ext_display": None,
        "atom_liq_display":    None,
        "atom_css_display":    None,
        "atom_mow_display":    None,
    }


def _safe_str(value: Any) -> str | None:
    try:
        if pd.isna(value):
            return None
    except (TypeError, ValueError):
        pass
    if value is None:
        return None
    s = str(value).strip()
    return s if s else None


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