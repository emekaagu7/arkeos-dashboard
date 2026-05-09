from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from typing import Optional


@dataclass
class AtomSnapshot:
    timestamp: datetime
    symbol: str
    price: Optional[float]

    atom_hmm: Optional[float]
    atom_rv: Optional[float]
    atom_vp: Optional[float]
    atom_vp_ext: Optional[float]
    atom_liq: Optional[float]
    atom_css: Optional[float]
    atom_mow: Optional[float]

    hmm_regime: Optional[str] = None
    vp_context: Optional[str] = None
    va_position: Optional[str] = None
    ml_poc_position: Optional[str] = None
    profile_shape: Optional[str] = None
    vol_regime: Optional[str] = None
    vol_state: Optional[str] = None
    nearest_short_dist_pct: Optional[float] = None
    nearest_long_dist_pct: Optional[float] = None