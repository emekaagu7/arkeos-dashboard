from __future__ import annotations

from typing import Iterable

import pandas as pd


def apply_placeholder_carry_forward(
    df: pd.DataFrame,
    atom_columns: Iterable[str],
    placeholder_value: float = 50.0,
) -> pd.DataFrame:
    """
    Apply placeholder handling to atom columns.

    Rules:
    - raw value remains untouched in <col>_raw
    - if current value == placeholder and previous non-placeholder exists:
        display value = previous valid
    - if current value == placeholder and no previous non-placeholder exists:
        display value = NaN
    - record flags:
        <col>_is_placeholder
        <col>_is_carried_forward
        <col>_display
    """
    out = df.copy()

    for col in atom_columns:
        if col not in out.columns:
            continue

        raw_col = f"{col}_raw"
        placeholder_flag = f"{col}_is_placeholder"
        carry_flag = f"{col}_is_carried_forward"
        display_col = f"{col}_display"

        out[raw_col] = pd.to_numeric(out[col], errors="coerce")
        out[placeholder_flag] = out[raw_col].eq(placeholder_value)

        valid_series = out[raw_col].where(~out[placeholder_flag])
        carried = valid_series.ffill()

        out[display_col] = out[raw_col]
        out.loc[out[placeholder_flag], display_col] = carried[out[placeholder_flag]]

        out[carry_flag] = out[placeholder_flag] & out[display_col].notna()

        # If no previous valid value exists, keep NaN instead of placeholder 50
        out.loc[out[placeholder_flag] & ~out[carry_flag], display_col] = pd.NA

    return out