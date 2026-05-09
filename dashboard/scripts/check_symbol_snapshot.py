from __future__ import annotations

import sys
from pathlib import Path

CURRENT_FILE = Path(__file__).resolve()
DASHBOARD_ROOT = CURRENT_FILE.parents[1]
BACKEND_ROOT = DASHBOARD_ROOT / "backend"
sys.path.append(str(BACKEND_ROOT))

from app.services.symbol_snapshot_service import SymbolSnapshotService


def main() -> None:
    service = SymbolSnapshotService()
    snapshot = service.build_snapshot(
        symbol="SOLUSDT",
        interval="15m",
        visible_bars=96,
        warmup_bars=80,
    )

    print("\n=== SYMBOL SNAPSHOT ===")
    print("Symbol:", snapshot["symbol"])

    print("\n=== PRICE PANEL ===")
    print("Last close:", snapshot["price_panel"]["last_close"])
    print("Candles:", len(snapshot["price_panel"]["candles"]))
    print("VP buckets:", len(snapshot["price_panel"]["volume_profile_24h"]["histogram"]))

    print("\n=== ATOM PANELS ===")
    for panel_name, panel_payload in snapshot["atom_panels"].items():
        native_counts = {k: len(v) for k, v in panel_payload["native_series"].items()}
        aligned_counts = {k: len(v) for k, v in panel_payload["aligned_15m_series"].items()}
        print(f"{panel_name}:")
        print("  native  :", native_counts)
        print("  aligned :", aligned_counts)

    print("\n=== STATE CARD ===")
    for k, v in snapshot["state_card"].items():
        if k != "atom_snapshot":
            print(f"{k}: {v}")

    print("\n=== TRADE OVERLAYS ===")
    print("overlay count:", len(snapshot["trade_overlays"]))

    print("\n=== EQUITY SUMMARY ===")
    print(snapshot["equity_summary"])

    print("\nBatch 3 symbol snapshot: OK")


if __name__ == "__main__":
    main()