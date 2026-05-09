from __future__ import annotations

import sys
from pathlib import Path
from pprint import pprint

CURRENT_FILE = Path(__file__).resolve()
DASHBOARD_ROOT = CURRENT_FILE.parents[1]
BACKEND_ROOT = DASHBOARD_ROOT / "backend"
sys.path.append(str(BACKEND_ROOT))

from app.services.trade_service import TradeService


def main() -> None:
    service = TradeService()
    overlays = service.get_trade_overlays(symbol="SOLUSDT", timeframe="15m")

    print(f"\nOverlay count: {len(overlays)}\n")
    for i, overlay in enumerate(overlays[:5], start=1):
        print(f"--- Overlay {i} ---")
        pprint(overlay)
        print()

if __name__ == "__main__":
    main()