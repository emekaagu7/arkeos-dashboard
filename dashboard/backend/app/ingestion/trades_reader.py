from __future__ import annotations

from pathlib import Path
from typing import Optional, Tuple

import pandas as pd

from app.ingestion.file_locator import LiveFileLocator
from app.transforms.timestamps import parse_datetime_column


def _extract_first_float(value: object) -> float | None:
    """
    Extract the first numeric token from strings like:
      '84.22, TP'
      '84.22 TP'
      '84.22'
      'TP @ 84.22'
    """
    if value is None or pd.isna(value):
        return None

    text = str(value).strip()
    if not text:
        return None

    import re

    match = re.search(r"-?\d+(?:\.\d+)?", text)
    if not match:
        return None

    try:
        return float(match.group(0))
    except Exception:
        return None


def _extract_exit_reason(value: object) -> str | None:
    if value is None or pd.isna(value):
        return None

    text = str(value).strip()
    if not text:
        return None

    parts = [p.strip() for p in text.split(",") if p.strip()]
    if len(parts) >= 2:
        return parts[1]

    # If there is no comma, keep only non-numeric remainder when possible
    import re
    cleaned = re.sub(r"-?\d+(?:\.\d+)?", "", text).strip(" -:@")
    return cleaned or None


class TradesReader:
    def __init__(self) -> None:
        self.locator = LiveFileLocator()

    def load_for_symbol(self, symbol: str, timeframe: str = "15m") -> pd.DataFrame:
        path = self.locator.find_trade_file(symbol, timeframe=timeframe)
        return self.load_file(path, symbol=symbol)

    def load_file(self, path: Path, symbol: Optional[str] = None) -> pd.DataFrame:
        df = pd.read_csv(path)

        # ---- Symbol ----
        if "Symbol" in df.columns:
            df["symbol"] = df["Symbol"].astype(str).str.upper()
        elif "symbol" in df.columns:
            df["symbol"] = df["symbol"].astype(str).str.upper()
        else:
            df["symbol"] = symbol.upper() if symbol else "UNKNOWN"

        if symbol:
            df = df[df["symbol"].eq(symbol.upper())].copy()

        # ---- Timeframe ----
        if "TF" in df.columns:
            df["timeframe"] = df["TF"].astype(str)
        elif "tf" in df.columns:
            df["timeframe"] = df["tf"].astype(str)
        else:
            df["timeframe"] = pd.NA

        # ---- Side ----
        if "Long/Short" in df.columns:
            df["side"] = df["Long/Short"].astype(str).str.strip()
        elif "side" in df.columns:
            df["side"] = df["side"].astype(str).str.strip()
        else:
            df["side"] = pd.NA

        # ---- Timestamps ----
        if "Entry Time (Budapest)" in df.columns:
            df["entry_time_utc"] = parse_datetime_column(
                df["Entry Time (Budapest)"],
                assume_tz="Europe/Budapest",
                target_tz="UTC",
            )
        else:
            df["entry_time_utc"] = pd.NaT

        if "Exit Time (Budapest)" in df.columns:
            df["exit_time_utc"] = parse_datetime_column(
                df["Exit Time (Budapest)"],
                assume_tz="Europe/Budapest",
                target_tz="UTC",
            )
        else:
            df["exit_time_utc"] = pd.NaT

        # ---- Core prices ----
        df["entry_price"] = (
            pd.to_numeric(df["Entry price"], errors="coerce")
            if "Entry price" in df.columns
            else pd.NA
        )

        df["sl_initial"] = (
            pd.to_numeric(df["SL (initial)"], errors="coerce")
            if "SL (initial)" in df.columns
            else pd.NA
        )

        # IMPORTANT:
        # this field is assumed to contain a trigger PRICE, not merely a % label.
        # If your live writer stores mixed strings here, this extracts the first float.
        if "TP (trigger price, %)" in df.columns:
            raw_tp = df["TP (trigger price, %)"]
            if pd.api.types.is_numeric_dtype(raw_tp):
                df["tp_trigger"] = pd.to_numeric(raw_tp, errors="coerce")
            else:
                df["tp_trigger"] = raw_tp.apply(_extract_first_float)
        else:
            df["tp_trigger"] = pd.NA

        # ---- Exit parsing ----
        if "Exit (price, reason)" in df.columns:
            df["exit_raw"] = df["Exit (price, reason)"]
            df["exit_price"] = df["exit_raw"].apply(_extract_first_float)
            df["exit_reason"] = df["exit_raw"].apply(_extract_exit_reason)
        else:
            df["exit_raw"] = pd.NA
            df["exit_price"] = pd.NA
            df["exit_reason"] = pd.NA

        # ---- Performance ----
        numeric_map = {
            "Bars Held": "bars_held",
            "Margin USD": "margin_usd",
            "ROE USD": "roe_usd",
            "ROE %": "roe_pct",
            "Wallet": "wallet",
        }

        for source, target in numeric_map.items():
            if source in df.columns:
                df[target] = pd.to_numeric(df[source], errors="coerce")
            else:
                df[target] = pd.NA

        # ---- Optional context passthrough ----
        passthrough_cols = [
            "Strategy Tag",
            "Regime",
            "VP Context",
            "VA Position",
            "Profile Shape",
            "ML POC Position",
            "Atom HMM",
            "Atom RV",
            "Atom VP",
            "Atom VP Ext",
            "Atom MOW",
            "Atom Liq",
            "Atom CSS",
        ]
        for col in passthrough_cols:
            if col not in df.columns:
                df[col] = pd.NA

        return df.sort_values("entry_time_utc").reset_index(drop=True)