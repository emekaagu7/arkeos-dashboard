from __future__ import annotations

from dataclasses import asdict
from pathlib import Path
from typing import Any, Dict, List

import pandas as pd


class RollingVolumeProfileEngine:
    """
    Dashboard-facing wrapper around the existing institutional
    fixed-range rolling 24h volume profile logic.

    This wrapper expects 15m candles and computes the primary meso
    24h profile using a closed-bar window.
    """

    def __init__(self, reports_root: Path) -> None:
        self.reports_root = reports_root
        self._vp_module = self._load_vp_module()

    def _load_vp_module(self):
        """
        Import ``core/confluence/volume_profile.py`` (repo root), sibling of ``dashboard/``.

        ``reports_root`` must be the ``dashboard/`` directory (see ``get_project_paths``).
        """
        import importlib.util
        import sys

        vp_path = (
            self.reports_root.parent / "core" / "confluence" / "volume_profile.py"
        ).resolve()
        if not vp_path.exists():
            raise FileNotFoundError(
                f"Expected volume profile at core/confluence/volume_profile.py: {vp_path}"
            )

        spec = importlib.util.spec_from_file_location("user_volume_profile", vp_path)
        if spec is None or spec.loader is None:
            raise ImportError(f"Could not load module from {vp_path}")

        module = importlib.util.module_from_spec(spec)
        sys.modules["user_volume_profile"] = module
        spec.loader.exec_module(module)
        return module

    def build_profile(self, candles_df: pd.DataFrame) -> Dict[str, Any]:
        """
        Build a 24h rolling fixed-range volume profile from 15m candles.

        Expects columns:
            open_time_utc, open, high, low, close, volume
        """
        if len(candles_df) < 96:
            raise ValueError(
                f"Need at least 96 candles for 24h VP on 15m, got {len(candles_df)}"
            )

        df = candles_df.copy()
        df = df.set_index("open_time_utc")

        vp_calc = self._vp_module.VolumeProfileCalculator(lookback_hours=24)
        profile = vp_calc.calculate(df, end_idx=len(df) - 2)
        nodes = vp_calc.detect_volume_nodes(profile)

        histogram = [
            {"price": float(price), "volume": float(volume)}
            for price, volume in sorted(profile.price_levels.items())
        ]

        return {
            "vpoc": float(profile.vpoc),
            "value_area_high": float(profile.value_area_high),
            "value_area_low": float(profile.value_area_low),
            "total_volume": float(profile.total_volume),
            "start_time": str(profile.start_time),
            "end_time": str(profile.end_time),
            "hvn_levels": [float(x) for x in nodes.hvn_levels],
            "lvn_levels": [float(x) for x in nodes.lvn_levels],
            "histogram": histogram,
        }