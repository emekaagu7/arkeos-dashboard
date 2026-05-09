from __future__ import annotations

from pathlib import Path
from typing import Any, Dict, List, Optional

import pandas as pd

from app.core.constants import (
    PREFERRED_ALL_TRADES_FILES,
    PREFERRED_METRICS_PORTFOLIO_FILES,
    PREFERRED_METRICS_SYMBOL_FILES,
)
from app.ingestion.file_locator import LiveFileLocator
from app.transforms.timestamps import parse_datetime_column


class MetricsReader:
    """
    Read portfolio-level and per-symbol metrics from the live_klien directory.

    Source files
    ------------
    metrics_portfolio.csv  — cumulative portfolio snapshot written after every trade
    metrics_symbol.csv     — cumulative per-symbol snapshot written after every trade
    trades_live.csv        — master trade log for all symbols (one row per closed trade)

    Deduplication
    -------------
    The bot appends one row per closed trade to all three files.  When two
    symbols close at the same bar, metrics_portfolio.csv gets two rows at the
    same timestamp (each reflecting the cumulative state at that point).  We
    keep the LAST row per timestamp for the portfolio file (highest sequence =
    most up-to-date) and the LAST row per (symbol, timestamp) pair for the
    symbol file.
    """

    def __init__(self) -> None:
        self.locator = LiveFileLocator()

    # ------------------------------------------------------------------
    # Public read methods
    # ------------------------------------------------------------------

    def load_portfolio_metrics(self) -> pd.DataFrame:
        """
        Return the full portfolio metrics history, deduplicated.

        Columns (standardised):
            timestamp_utc, trades, wins, win_pct, pnl_usd, roe_pct,
            max_dd_usd, ulcer_index, sharpe_ratio, equity
        """
        path = self._find_file(
            PREFERRED_METRICS_PORTFOLIO_FILES,
            glob_pattern="metrics_portfolio*.csv",
            label="metrics_portfolio",
        )
        df = pd.read_csv(path, encoding="utf-8-sig")
        df.columns = df.columns.astype(str).str.strip()

        df = self._parse_asof_timestamp(df)
        df = self._standardise_portfolio_columns(df)

        # Keep last row per timestamp
        df = (
            df.sort_values("timestamp_utc")
              .drop_duplicates(subset=["timestamp_utc"], keep="last")
              .reset_index(drop=True)
        )
        return df

    def load_symbol_metrics(self) -> pd.DataFrame:
        """
        Return per-symbol metrics history, deduplicated to latest row per symbol.

        Columns (standardised):
            timestamp_utc, symbol, trades, wins, win_pct, pnl_usd, roe_pct,
            max_dd_usd, ulcer_index, sharpe_ratio, equity
        """
        path = self._find_file(
            PREFERRED_METRICS_SYMBOL_FILES,
            glob_pattern="metrics_symbol*.csv",
            label="metrics_symbol",
        )
        df = pd.read_csv(path, encoding="utf-8-sig")
        df.columns = df.columns.astype(str).str.strip()

        df = self._parse_asof_timestamp(df)
        df = self._standardise_portfolio_columns(df)

        # Normalise symbol column
        if "Symbol" in df.columns:
            df["symbol"] = df["Symbol"].astype(str).str.upper().str.strip()
        elif "symbol" in df.columns:
            df["symbol"] = df["symbol"].astype(str).str.upper().str.strip()
        else:
            df["symbol"] = "UNKNOWN"

        # Keep last row per symbol (most recent cumulative state)
        df = (
            df.sort_values(["symbol", "timestamp_utc"])
              .drop_duplicates(subset=["symbol"], keep="last")
              .reset_index(drop=True)
        )
        return df

    def load_all_trades(self) -> pd.DataFrame:
        """
        Return the master trade log covering all symbols.

        Columns (standardised):
            symbol, timeframe, side, entry_time_utc, exit_time_utc,
            entry_price, exit_price, exit_reason, sl_initial, tp_trigger,
            bars_held, margin_usd, roe_usd, roe_pct, wallet,
            strategy_tag, regime, vp_context, va_position, profile_shape,
            ml_poc_position, confluence_grade, ema_quality,
            atom_hmm, atom_rv, atom_vp, atom_vp_ext,
            atom_mow, atom_liq, atom_css
        """
        path = self._find_file(
            PREFERRED_ALL_TRADES_FILES,
            glob_pattern="trades_live*.csv",
            label="trades_live",
        )
        df = pd.read_csv(path, encoding="utf-8-sig", on_bad_lines="skip")
        df.columns = df.columns.astype(str).str.strip()

        df = self._parse_trade_timestamps(df)
        df = self._standardise_trade_columns(df)

        return df.sort_values("entry_time_utc").reset_index(drop=True)

    # ------------------------------------------------------------------
    # Private helpers — timestamp parsing
    # ------------------------------------------------------------------

    def _parse_asof_timestamp(self, df: pd.DataFrame) -> pd.DataFrame:
        out = df.copy()
        for col in ("AsOf (Budapest)", "AsOf", "timestamp", "Timestamp"):
            if col in out.columns:
                out["timestamp_utc"] = parse_datetime_column(
                    out[col],
                    assume_tz="Europe/Budapest",
                    target_tz="UTC",
                )
                return out
        raise KeyError(
            "Could not find an AsOf timestamp column in metrics file. "
            f"Available columns: {list(df.columns)}"
        )

    def _parse_trade_timestamps(self, df: pd.DataFrame) -> pd.DataFrame:
        out = df.copy()

        if "Entry Time (Budapest)" in out.columns:
            out["entry_time_utc"] = parse_datetime_column(
                out["Entry Time (Budapest)"],
                assume_tz="Europe/Budapest",
                target_tz="UTC",
            )
        else:
            out["entry_time_utc"] = pd.NaT

        if "Exit Time (Budapest)" in out.columns:
            out["exit_time_utc"] = parse_datetime_column(
                out["Exit Time (Budapest)"],
                assume_tz="Europe/Budapest",
                target_tz="UTC",
            )
        else:
            out["exit_time_utc"] = pd.NaT

        return out

    # ------------------------------------------------------------------
    # Private helpers — column standardisation
    # ------------------------------------------------------------------

    def _standardise_portfolio_columns(self, df: pd.DataFrame) -> pd.DataFrame:
        out = df.copy()

        numeric_map: Dict[str, str] = {
            "Trades":        "trades",
            "Wins":          "wins",
            "Win%":          "win_pct",
            "PnL USD":       "pnl_usd",
            "ROE %":         "roe_pct",
            "MaxDD USD":     "max_dd_usd",
            "Ulcer Index":   "ulcer_index",
            "Sharpe Ratio":  "sharpe_ratio",
            "Equity":        "equity",
        }
        for src, tgt in numeric_map.items():
            if src in out.columns:
                out[tgt] = pd.to_numeric(out[src], errors="coerce")
            else:
                out[tgt] = pd.NA

        return out

    def _standardise_trade_columns(self, df: pd.DataFrame) -> pd.DataFrame:
        import re

        out = df.copy()

        # Symbol
        if "Symbol" in out.columns:
            out["symbol"] = out["Symbol"].astype(str).str.upper().str.strip()
        elif "symbol" in out.columns:
            out["symbol"] = out["symbol"].astype(str).str.upper().str.strip()
        else:
            out["symbol"] = "UNKNOWN"

        # Timeframe
        out["timeframe"] = (
            out["TF"].astype(str) if "TF" in out.columns else pd.Series(pd.NA, index=out.index)
        )

        # Side
        if "Long/Short" in out.columns:
            out["side"] = out["Long/Short"].astype(str).str.strip()
        elif "side" in out.columns:
            out["side"] = out["side"].astype(str).str.strip()
        else:
            out["side"] = pd.NA

        # Core prices
        out["entry_price"] = pd.to_numeric(
            out.get("Entry price", pd.Series(pd.NA, index=out.index)), errors="coerce"
        )
        out["sl_initial"] = pd.to_numeric(
            out.get("SL (initial)", pd.Series(pd.NA, index=out.index)), errors="coerce"
        )

        # TP — stored as "613.07, 150.71" — extract first float
        def _first_float(v: object) -> Optional[float]:
            if v is None or pd.isna(v):
                return None
            m = re.search(r"-?\d+(?:\.\d+)?", str(v))
            return float(m.group(0)) if m else None

        # Exit price + reason — stored as "2207.67, SL"
        def _exit_price(v: object) -> Optional[float]:
            return _first_float(v)

        def _exit_reason(v: object) -> Optional[str]:
            if v is None or pd.isna(v):
                return None
            parts = [p.strip() for p in str(v).split(",") if p.strip()]
            return parts[1] if len(parts) >= 2 else None

        raw_tp = out.get("TP (trigger price, %)", pd.Series(pd.NA, index=out.index))
        if pd.api.types.is_numeric_dtype(raw_tp):
            out["tp_trigger"] = pd.to_numeric(raw_tp, errors="coerce")
        else:
            out["tp_trigger"] = raw_tp.apply(_first_float)

        raw_exit = out.get("Exit (price, reason)", pd.Series(pd.NA, index=out.index))
        out["exit_price"]  = raw_exit.apply(_exit_price)
        out["exit_reason"] = raw_exit.apply(_exit_reason)

        # Performance numerics
        perf_map: Dict[str, str] = {
            "Bars Held":  "bars_held",
            "Margin USD": "margin_usd",
            "ROE USD":    "roe_usd",
            "ROE %":      "roe_pct",
            "Wallet":     "wallet",
        }
        for src, tgt in perf_map.items():
            out[tgt] = pd.to_numeric(
                out.get(src, pd.Series(pd.NA, index=out.index)), errors="coerce"
            )

        # Context passthrough
        str_map: Dict[str, str] = {
            "Strategy Tag":     "strategy_tag",
            "Regime":           "regime",
            "VP Context":       "vp_context",
            "VA Position":      "va_position",
            "Profile Shape":    "profile_shape",
            "ML POC Position":  "ml_poc_position",
            "Confluence Grade": "confluence_grade",
            "Vol Regime":       "vol_regime",
            "Vol State":        "vol_state",
            "Trading Session":  "trading_session",
            "EMA Quality":      "ema_quality",
        }
        for src, tgt in str_map.items():
            if src in out.columns:
                out[tgt] = out[src].astype(str).where(out[src].notna(), other=None)
            else:
                out[tgt] = None

        # Atom scores
        atom_map: Dict[str, str] = {
            "Atom HMM":     "atom_hmm",
            "Atom RV":      "atom_rv",
            "Atom VP":      "atom_vp",
            "Atom VP Ext":  "atom_vp_ext",
            "Atom MOW":     "atom_mow",
            "Atom Liq":     "atom_liq",
            "Atom CSS":     "atom_css",
        }
        for src, tgt in atom_map.items():
            out[tgt] = pd.to_numeric(
                out.get(src, pd.Series(pd.NA, index=out.index)), errors="coerce"
            )

        return out

    # ------------------------------------------------------------------
    # Private helpers — file discovery
    # ------------------------------------------------------------------

    def _find_file(
        self,
        preferred: List[str],
        glob_pattern: str,
        label: str,
    ) -> Path:
        live_dir = self.locator.live_dir

        for name in preferred:
            p = live_dir / name
            if p.exists():
                return p

        candidates = sorted(
            live_dir.glob(glob_pattern),
            key=lambda p: p.stat().st_mtime,
            reverse=True,
        )
        if not candidates:
            raise FileNotFoundError(
                f"No {label} file found in {live_dir}. "
                f"Tried: {preferred} and glob '{glob_pattern}'."
            )
        return candidates[0]
