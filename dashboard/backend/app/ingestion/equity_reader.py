from __future__ import annotations

from pathlib import Path

import pandas as pd

from app.ingestion.file_locator import LiveFileLocator
from app.transforms.timestamps import choose_and_normalize_timestamp


class EquityReader:
    def __init__(self) -> None:
        self.locator = LiveFileLocator()

    def load(self) -> pd.DataFrame:
        path = self.locator.find_equity_file()
        return self.load_file(path)

    def load_file(self, path: Path) -> pd.DataFrame:
        df = pd.read_csv(path, encoding="utf-8-sig")
        df.columns = df.columns.astype(str).str.strip()

        df = choose_and_normalize_timestamp(
            df,
            candidates=[
                "timestamp",
                "Timestamp",
                "Time (Budapest)",
                "Time",
                "Datetime",
                "Date",
            ],
            assume_tz="Europe/Budapest",
            target_tz="UTC",
            output_col="timestamp_utc",
        )

        df["equity"] = pd.NA
        eq_col = None
        for c in df.columns:
            cl = str(c).strip().lower()
            if cl in ("equity", "cum equity", "portfolio_equity", "wallet"):
                eq_col = c
                break
        if eq_col is not None:
            df["equity"] = pd.to_numeric(
                df[eq_col].astype(str).str.replace(",", "", regex=False).str.strip(),
                errors="coerce",
            )

        return df.sort_values("timestamp_utc").reset_index(drop=True)