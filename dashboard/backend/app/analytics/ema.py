from __future__ import annotations

import pandas as pd


def add_ema_columns(
    df: pd.DataFrame,
    price_col: str = "close",
    spans: tuple[int, ...] = (12, 21),
) -> pd.DataFrame:
    """
    Add EMA columns in-place style on a copied dataframe.
    """
    out = df.copy()

    for span in spans:
        out[f"ema_{span}"] = out[price_col].ewm(span=span, adjust=False).mean()

    return out