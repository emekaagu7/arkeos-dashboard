from __future__ import annotations

import requests


def main() -> None:
    base = "http://127.0.0.1:8000/api"

    print("\n=== HEALTH ===")
    print(requests.get(f"{base}/health", timeout=10).json())

    print("\n=== SYMBOLS ===")
    print(requests.get(f"{base}/symbols", timeout=10).json())

    print("\n=== SNAPSHOT SOLUSDT ===")
    snap = requests.get(
        f"{base}/snapshot/SOLUSDT",
        params={"interval": "15m", "visible_bars": 96, "warmup_bars": 80},
        timeout=30,
    ).json()

    print("symbol:", snap["symbol"])
    print("candles:", len(snap["price_panel"]["candles"]))
    print("overlays:", len(snap["trade_overlays"]))
    print("state last_update:", snap["state_card"]["last_update"])

    print("\nBatch 4 API layer: OK")


if __name__ == "__main__":
    main()