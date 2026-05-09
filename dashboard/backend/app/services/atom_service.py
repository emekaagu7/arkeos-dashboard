from __future__ import annotations

from typing import Any, Dict

import pandas as pd

from app.analytics.atom_panels import build_atom_panels
from app.ingestion.enhancement_reader import EnhancementLogReader


class AtomService:
    def __init__(self) -> None:
        self.reader = EnhancementLogReader()

    def get_atom_dataframe(self, symbol: str) -> pd.DataFrame:
        return self.reader.load_for_symbol(symbol)

    def get_atom_panels(
        self,
        symbol: str,
        candle_df: pd.DataFrame,
        display_candles: pd.DataFrame,
    ) -> Dict[str, Any]:
        atom_df = self.get_atom_dataframe(symbol)
        return build_atom_panels(
            atom_df=atom_df,
            candle_df=candle_df,
            display_candles=display_candles,
        )