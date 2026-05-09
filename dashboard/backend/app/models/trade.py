from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from typing import Optional


@dataclass
class TradeRow:
    symbol: str
    timeframe: Optional[str]
    side: Optional[str]

    entry_time: Optional[datetime]
    entry_price: Optional[float]

    sl_initial: Optional[float]
    tp_trigger: Optional[float]

    exit_time: Optional[datetime]
    exit_price: Optional[float]
    exit_reason: Optional[str]

    bars_held: Optional[float]
    roe_usd: Optional[float]
    roe_pct: Optional[float]
    cum_equity: Optional[float]