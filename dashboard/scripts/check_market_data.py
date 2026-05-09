from __future__ import annotations

import sys
from pathlib import Path

_CURRENT = Path(__file__).resolve()
_DASHBOARD_ROOT = _CURRENT.parents[1]
_BACKEND_ROOT = _DASHBOARD_ROOT / "backend"
sys.path.insert(0, str(_BACKEND_ROOT))

from app.services.market_service import MarketService


def main() -> None:
    service = MarketService()

    fetch = service.get_market_package(
        symbol="SOLUSDT",
        interval="15m",
        visible_bars=96,
        warmup_bars=80,
    )
    package = fetch.market_package

    print("\n=== MARKET PACKAGE ===")
    print("Symbol       :", package["symbol"])
    print("Interval     :", package["interval"])
    print("Last Close   :", package["last_close"])
    print("Last Open Bar:", package["last_open_time"])

    print("\n=== LAST 5 CANDLES ===")
    for row in package["candles"][-5:]:
        print(
            row["open_time_utc"],
            "O:", row["open"],
            "H:", row["high"],
            "L:", row["low"],
            "C:", row["close"],
            "EMA12:", row["ema_12"],
            "EMA21:", row["ema_21"],
        )

    vp = package["volume_profile_24h"]
    print("\n=== VOLUME PROFILE 24H ===")
    print("VPOC:", vp["vpoc"])
    print("VAH :", vp["value_area_high"])
    print("VAL :", vp["value_area_low"])
    print("HVN count:", len(vp["hvn_levels"]))
    print("LVN count:", len(vp["lvn_levels"]))
    print("Histogram buckets:", len(vp["histogram"]))

    print("\nBatch 2 market layer: OK")


if __name__ == "__main__":
    main()