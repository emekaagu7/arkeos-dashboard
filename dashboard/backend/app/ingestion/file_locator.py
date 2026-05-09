from __future__ import annotations

from pathlib import Path
from typing import Optional

from app.core.config import load_config
from app.core.paths import get_project_paths


class LiveFileLocator:
    """
    Resolve live source files from live_klien/.

    Responsibilities:
    - find latest enhancement log for a symbol
    - find best matching trade file for a symbol
    - find equity file
    """

    def __init__(self) -> None:
        self.cfg = load_config()
        self.paths = get_project_paths()
        self.live_dir = self.paths.live_klien_dir

        if not self.live_dir.exists():
            raise FileNotFoundError(f"live_klien directory not found: {self.live_dir}")

    def find_latest_enhancement_file(self, symbol: str) -> Path:
        """
        Example matches:
            enhancement_logs_SOLUSDT.csv
            enhancement_logs_SOLUSDT_5m.csv
            enhancement_logs_SOLUSDT_15m.csv
        """
        symbol_upper = symbol.upper()
        candidates = sorted(
            self.live_dir.glob(f"enhancement_logs_{symbol_upper}*.csv"),
            key=lambda p: p.stat().st_mtime,
            reverse=True,
        )

        if not candidates:
            raise FileNotFoundError(
                f"No enhancement log found for symbol={symbol_upper} in {self.live_dir}"
            )

        return candidates[0]

    def find_trade_file(self, symbol: str, timeframe: str = "15m") -> Path:
        symbol_upper = symbol.upper()

        preferred_names = [
            f"trades_live_{symbol_upper}_{timeframe}.csv",
            f"trades_live_{symbol_upper}.csv",
            "trades_live.csv",
        ]

        for name in preferred_names:
            p = self.live_dir / name
            if p.exists():
                return p

        candidates = sorted(
            self.live_dir.glob("trades_live*.csv"),
            key=lambda p: p.stat().st_mtime,
            reverse=True,
        )
        if not candidates:
            raise FileNotFoundError(f"No trade file found in {self.live_dir}")

        return candidates[0]

    def find_equity_file(self) -> Path:
        preferred_names = self.cfg["files"]["preferred_equity_files"]

        for name in preferred_names:
            p = self.live_dir / name
            if p.exists():
                return p

        candidates = sorted(
            self.live_dir.glob("portfolio_equity_curve*.csv"),
            key=lambda p: p.stat().st_mtime,
            reverse=True,
        )
        if not candidates:
            raise FileNotFoundError(f"No equity file found in {self.live_dir}")

        return candidates[0]