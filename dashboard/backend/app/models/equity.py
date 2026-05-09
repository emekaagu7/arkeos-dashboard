from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from typing import Optional


@dataclass
class EquityRow:
    timestamp: datetime
    equity: Optional[float]