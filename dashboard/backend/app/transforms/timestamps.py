from __future__ import annotations

from typing import Optional

import pandas as pd


def parse_datetime_column(
    series: pd.Series,
    assume_tz: Optional[str] = None,
    target_tz: str = "UTC",
) -> pd.Series:
    """
    Parse a datetime-like series and normalize to target timezone.

    Rules:
    - if timestamps already have tz info, convert to target_tz
    - if timestamps are naive and assume_tz is provided, localize first
    - if timestamps are naive and assume_tz is None, treat as UTC
    """
    ts = pd.to_datetime(series, errors="coerce")

    if getattr(ts.dt, "tz", None) is None:
        ts = ts.dt.tz_localize(assume_tz or "UTC", ambiguous="NaT", nonexistent="NaT")

    return ts.dt.tz_convert(target_tz)


def choose_and_normalize_timestamp(
    df: pd.DataFrame,
    candidates: list[str],
    assume_tz: Optional[str] = None,
    target_tz: str = "UTC",
    output_col: str = "timestamp_utc",
) -> pd.DataFrame:
    """
    Find first matching timestamp column, normalize it, and store into output_col.
    """
    out = df.copy()

    selected = None
    for col in candidates:
        if col in out.columns:
            selected = col
            break

    if selected is None:
        raise KeyError(f"No timestamp column found among candidates: {candidates}")

    out[output_col] = parse_datetime_column(
        out[selected],
        assume_tz=assume_tz,
        target_tz=target_tz,
    )

    return out