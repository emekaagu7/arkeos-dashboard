from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Dict, List


@dataclass
class SymbolSnapshot:
    symbol: str
    price_panel: Dict[str, Any]
    atom_panels: Dict[str, Any]
    state_card: Dict[str, Any]
    trade_overlays: List[Dict[str, Any]]
    equity_summary: Dict[str, Any]

    def to_dict(self) -> Dict[str, Any]:
        return {
            "symbol": self.symbol,
            "price_panel": self.price_panel,
            "atom_panels": self.atom_panels,
            "state_card": self.state_card,
            "trade_overlays": self.trade_overlays,
            "equity_summary": self.equity_summary,
        }