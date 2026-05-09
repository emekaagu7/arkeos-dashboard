from __future__ import annotations

# ---------------------------------------------------------------------------
# Atom columns — raw names in the enhancement log CSV
# ---------------------------------------------------------------------------
ATOM_COLUMNS = [
    "Atom HMM",
    "Atom RV",
    "Atom VP",
    "Atom VP Ext",
    "Atom Liq",
    "Atom CSS",
    "Atom MOW",
]

# Maps raw CSV column name → internal snake_case name used throughout the app
ATOM_COLUMN_RENAMES = {
    "Atom HMM":     "atom_hmm",
    "Atom RV":      "atom_rv",
    "Atom VP":      "atom_vp",
    "Atom VP Ext":  "atom_vp_ext",
    "Atom Liq":     "atom_liq",
    "Atom CSS":     "atom_css",
    "Atom MOW":     "atom_mow",
}

# ---------------------------------------------------------------------------
# Context columns — categorical / float fields read from the enhancement log.
# Each key is the standardised internal name.  The value is an ordered list of
# candidate column names to try (first match wins).
# ---------------------------------------------------------------------------
CONTEXT_COLUMN_CANDIDATES: dict[str, list[str]] = {
    # --- existing ---
    "hmm_regime":              ["HMM Regime",        "hmm_regime"],
    "vp_context":              ["VP Context",         "vp_context"],
    "va_position":             ["VA Position",        "va_position"],
    "ml_poc_position":         ["ML POC Position",    "poc_position",   "ml_poc_position"],
    "profile_shape":           ["Profile Shape",      "profile_shape"],
    "vol_regime":              ["vol_regime",         "Vol Regime"],
    "vol_state":               ["vol_state",          "Vol State"],
    "nearest_short_dist_pct":  ["nearest_short_dist_pct", "Nearest Short Dist %"],
    "nearest_long_dist_pct":   ["nearest_long_dist_pct",  "Nearest Long Dist %"],
    # --- new: flow / regime context needed for atom panel badges ---
    "liq_oi_trend":            ["liq_oi_trend",       "liq_side"],
    "mo_bias":                 ["mo_bias"],
    "comp_regime":             ["comp_regime"],
}

# ---------------------------------------------------------------------------
# Timestamp column candidates — tried in order, first match wins
# ---------------------------------------------------------------------------
TIMESTAMP_CANDIDATES = [
    "timestamp",
    "Timestamp",
    "time",
    "Time",
    "datetime",
    "Datetime",
    "Entry Time (Budapest)",
    "Exit Time (Budapest)",
]

# ---------------------------------------------------------------------------
# Symbol column candidates
# ---------------------------------------------------------------------------
SYMBOL_CANDIDATES = [
    "symbol",
    "Symbol",
]

# ---------------------------------------------------------------------------
# Preferred file names searched inside live_klien_dir.
# The locator tries each name in order; the first existing file wins.
# ---------------------------------------------------------------------------
PREFERRED_METRICS_PORTFOLIO_FILES = [
    "metrics_portfolio.csv",
]

PREFERRED_METRICS_SYMBOL_FILES = [
    "metrics_symbol.csv",
]

PREFERRED_ALL_TRADES_FILES = [
    "trades_live.csv",
]

# ---------------------------------------------------------------------------
# Scalar sentinels
# ---------------------------------------------------------------------------
PLACEHOLDER_DEFAULT: float = 50.0
INTERNAL_TIMEZONE: str = "UTC"
DISPLAY_TIMEZONE: str = "Europe/Budapest"