"""
Smoke-test live CSV ingestion: enhancement log, trades, equity.

Run from anywhere:
  python dashboard/scripts/check_live_data.py
  python dashboard/scripts/check_live_data.py --symbol ETHUSDT --timeframe 15m

Requires: pandas, PyYAML. Paths from dashboard/config/paths.yaml (live_klien → ../live_klien).
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

# dashboard/backend on path so `import app...` works
_CURRENT = Path(__file__).resolve()
_DASHBOARD_ROOT = _CURRENT.parents[1]
_BACKEND_ROOT = _DASHBOARD_ROOT / "backend"
sys.path.insert(0, str(_BACKEND_ROOT))

from app.ingestion.enhancement_reader import EnhancementLogReader
from app.ingestion.equity_reader import EquityReader
from app.ingestion.file_locator import LiveFileLocator
from app.ingestion.trades_reader import TradesReader


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description="Verify live_klien CSV readers")
    p.add_argument("--symbol", default="SOLUSDT", help="e.g. SOLUSDT, ETHUSDT")
    p.add_argument("--timeframe", default="15m", help="e.g. 15m, 5m")
    args = p.parse_args(argv)

    symbol = args.symbol.upper()
    timeframe = args.timeframe

    try:
        locator = LiveFileLocator()
        enhancement_path = locator.find_latest_enhancement_file(symbol)
        trades_path = locator.find_trade_file(symbol, timeframe)
        equity_path = locator.find_equity_file()
    except FileNotFoundError as e:
        print("Path error:", e, file=sys.stderr)
        return 1

    print("\n=== FILES ===")
    print("Enhancement:", enhancement_path)
    print("Trades     :", trades_path)
    print("Equity     :", equity_path)

    enhancement_df = EnhancementLogReader().load_for_symbol(symbol)
    trades_df = TradesReader().load_for_symbol(symbol, timeframe=timeframe)
    equity_df = EquityReader().load()

    print("\n=== ENHANCEMENT SAMPLE ===")
    cols = [
        "timestamp_utc",
        "symbol",
        "price",
        "atom_hmm",
        "atom_hmm_display",
        "atom_rv",
        "atom_rv_display",
        "atom_vp",
        "atom_vp_display",
        "atom_liq",
        "atom_liq_display",
        "atom_css",
        "atom_css_display",
        "atom_mow",
        "atom_mow_display",
        "vp_context",
        "va_position",
        "profile_shape",
    ]
    existing_cols = [c for c in cols if c in enhancement_df.columns]
    print(enhancement_df[existing_cols].tail(5).to_string(index=False))

    print("\n=== TRADES SAMPLE ===")
    trade_cols = [
        "entry_time_utc",
        "symbol",
        "timeframe",
        "side",
        "entry_price",
        "bars_held",
        "roe_usd",
        "roe_pct",
        "cum_equity",
    ]
    trade_existing = [c for c in trade_cols if c in trades_df.columns]
    print(trades_df[trade_existing].tail(5).to_string(index=False))

    print("\n=== EQUITY SAMPLE ===")
    equity_cols = [c for c in ["timestamp_utc", "equity"] if c in equity_df.columns]
    print(equity_df[equity_cols].tail(5).to_string(index=False))

    print("\nBatch 1 data foundation: OK")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
