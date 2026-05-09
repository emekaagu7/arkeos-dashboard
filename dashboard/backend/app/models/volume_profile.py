from __future__ import annotations

from dataclasses import dataclass
from typing import List, Optional


@dataclass
class VolumeProfileLevel:
    price: float
    volume: float


@dataclass
class VolumeProfileSummary:
    vpoc: float
    value_area_high: float
    value_area_low: float
    total_volume: float
    start_time: str
    end_time: str
    hvn_levels: List[float]
    lvn_levels: List[float]
    histogram: List[VolumeProfileLevel]