from __future__ import annotations

import csv
from pathlib import Path
from typing import Optional

import pandas as pd

from app.core.constants import (
    ATOM_COLUMNS,
    ATOM_COLUMN_RENAMES,
    CONTEXT_COLUMN_CANDIDATES,
    SYMBOL_CANDIDATES,
    TIMESTAMP_CANDIDATES,
)
from app.ingestion.file_locator import LiveFileLocator
from app.transforms.placeholder_fill import apply_placeholder_carry_forward
from app.transforms.timestamps import choose_and_normalize_timestamp


def _read_enhancement_csv(path: Path) -> pd.DataFrame:
    """
    Read enhancement logs without column drift.

    Some rows append extra comma-separated fields (writer bug). The C CSV parser can
    mis-align later rows so ``price`` becomes NaN. We pad short rows and truncate long
    ones to the header width.
    """
    with path.open("r", encoding="utf-8-sig", newline="") as f:
        reader = csv.reader(f)
        header = [c.strip() for c in next(reader)]
        n = len(header)
        rows: list[list[str]] = []
        for parts in reader:
            if len(parts) < n:
                parts = parts + [""] * (n - len(parts))
            elif len(parts) > n:
                parts = parts[:n]
            rows.append(parts)
    return pd.DataFrame(rows, columns=header)


class EnhancementLogReader:
    """
    Read and standardize enhancement logs.

    Output goals:
    - clean timestamp_utc
    - standardized symbol column
    - raw atom columns preserved
    - display atom columns added via placeholder carry-forward
    """

    def __init__(self) -> None:
        self.locator = LiveFileLocator()

    def load_for_symbol(self, symbol: str) -> pd.DataFrame:
        path = self.locator.find_latest_enhancement_file(symbol)
        return self.load_file(path, symbol=symbol)

    def load_file(self, path: Path, symbol: Optional[str] = None) -> pd.DataFrame:
        df = _read_enhancement_csv(path)

        df = choose_and_normalize_timestamp(
            df,
            candidates=TIMESTAMP_CANDIDATES,
            assume_tz="UTC",
            target_tz="UTC",
            output_col="timestamp_utc",
        )

        df = self._standardize_symbol(df, symbol)
        df = self._standardize_price(df)
        df = self._bring_context_columns(df)
        df = apply_placeholder_carry_forward(df, atom_columns=ATOM_COLUMNS, placeholder_value=50.0)
        df = self._rename_atom_display_columns(df)

        df = df.sort_values("timestamp_utc").reset_index(drop=True)
        return df

    def _standardize_symbol(self, df: pd.DataFrame, symbol: Optional[str]) -> pd.DataFrame:
        out = df.copy()

        symbol_col = None
        for col in SYMBOL_CANDIDATES:
            if col in out.columns:
                symbol_col = col
                break

        if symbol_col is not None:
            out["symbol"] = out[symbol_col].astype(str).str.upper()
        elif symbol is not None:
            out["symbol"] = symbol.upper()
        else:
            out["symbol"] = "UNKNOWN"

        if symbol is not None:
            out = out[out["symbol"].eq(symbol.upper())].copy()

        return out

    def _standardize_price(self, df: pd.DataFrame) -> pd.DataFrame:
        out = df.copy()

        price_candidates = ["close", "Close", "price", "Price", "entry_price"]
        out["price"] = pd.NA

        for col in price_candidates:
            if col in out.columns:
                out["price"] = pd.to_numeric(out[col], errors="coerce")
                break

        return out

    def _bring_context_columns(self, df: pd.DataFrame) -> pd.DataFrame:
        out = df.copy()

        for target, candidates in CONTEXT_COLUMN_CANDIDATES.items():
            out[target] = pd.NA
            for col in candidates:
                if col in out.columns:
                    out[target] = out[col]
                    break

        return out

    def _rename_atom_display_columns(self, df: pd.DataFrame) -> pd.DataFrame:
        out = df.copy()

        for original, renamed in ATOM_COLUMN_RENAMES.items():
            if original in out.columns:
                out[renamed] = pd.to_numeric(out[original], errors="coerce")
                display_col = f"{original}_display"
                if display_col in out.columns:
                    out[f"{renamed}_display"] = pd.to_numeric(out[display_col], errors="coerce")
                else:
                    out[f"{renamed}_display"] = out[renamed]

        return out