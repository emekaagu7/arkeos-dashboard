"""Fundamentals API v4 — Liquidation Heatmap + Whale Orderflow

Key changes vs v3:
  - Heatmap endpoint now returns historical OI data from the 5m CSV
    so the OI chart below the heatmap can be rendered
  - Both endpoints match the events CSV date range to the candle date range
    (previously events were March 16, candles were March 20 → no overlap → no walls)
  - Wall active/historical split: active walls come from JSON, historical from events CSV
  - orderflow endpoint explicitly returns wall date coverage so frontend can report it
"""
from __future__ import annotations

import glob
import json
import os
import time
from pathlib import Path
from typing import Any

import pandas as pd  # type: ignore
from fastapi import APIRouter, HTTPException, Query  # type: ignore
from starlette.concurrency import run_in_threadpool

from app.core.paths import get_project_paths
from app.services.trade_service import TradeService

router = APIRouter()
trade_service = TradeService()

# ── Data roots ───────────────────────────────────────────────────────────
_BASE       = get_project_paths().fundamentals_dir
_HM_DATA    = _BASE / "liquidation_heatmap" / "data"
_HM_RAW     = _BASE / "liquidation_heatmap" / "raw"
_WOF_DATA   = _BASE / "whale_order_flow" / "data"
_WOF_EVENTS = _BASE / "whale_order_flow" / "wall_events"
_MOF_RAW    = _BASE / "mo_flow" / "raw"
_MOF_DATA   = _BASE / "mo_flow" / "data"

_CACHE_TTL = 60  # seconds

_cache: dict[str, dict] = {}

def _cache_get(key: str) -> dict | None:
    e = _cache.get(key)
    if e and (time.monotonic() - e["ts"]) < _CACHE_TTL:
        return e["data"]
    return None

def _cache_set(key: str, data: dict) -> None:
    _cache[key] = {"ts": time.monotonic(), "data": data}


# ── Helpers ──────────────────────────────────────────────────────────────

def _latest_csvs(directory: Path, symbol: str, suffix: str, n: int) -> list[Path]:
    pattern = str(directory / f"{symbol}_{suffix}_*.csv")
    files = sorted(glob.glob(pattern), key=os.path.getmtime, reverse=True)
    files_subset = files[:n]  # type: ignore
    return [Path(f) for f in files_subset]


def _load_json(path: Path) -> dict:
    with path.open(encoding="utf-8") as f:
        return json.load(f)


def _sf(val: Any) -> float | None:
    try:
        v = float(val)
        # type: ignore
        return round(v, 6)
    except Exception:
        return None


def _build_ohlc_from_mid(csvs: list[Path], tf_rule: str) -> list[dict]:
    """Build OHLC from 1m mid_price column, resampled to tf_rule.

    Optionally joins large print volume and split CVD (large_cvd_usd / retail_cvd_usd)
    from mo_flow 1m CSVs when those columns exist — used for institutional vs retail
    divergence charts on the orderflow page.
    """
    dfs = []
    for p in csvs:
        try:
            price_cols = ["mid_price", "price_close", "current_price", "price"]
            cols = ["timestamp_unix"] + price_cols
            extra = [
                "large_buy_vol_usd",
                "large_sell_vol_usd",
                "large_cvd_usd",
                "retail_cvd_usd",
            ]
            df = pd.read_csv(p, usecols=lambda c: c in cols + extra, engine="c")

            found_px = next((c for c in price_cols if c in df.columns), None)
            if found_px:
                df = df.rename(columns={found_px: "mid_price"})
                dfs.append(df)
        except Exception:
            pass
    if not dfs:
        return []

    raw = pd.concat(dfs, ignore_index=True)
    if "mid_price" not in raw.columns:
        return []

    raw["timestamp_unix"] = pd.to_numeric(raw["timestamp_unix"], errors="coerce")
    raw = raw.dropna(subset=["timestamp_unix"])
    raw["dt"] = pd.to_datetime(raw["timestamp_unix"], unit="s", utc=True)
    raw["mid_price"] = pd.to_numeric(raw["mid_price"], errors="coerce")
    raw = raw.sort_values("dt").set_index("dt")

    has_vol = "large_buy_vol_usd" in raw.columns and "large_sell_vol_usd" in raw.columns
    has_cvd_split = "large_cvd_usd" in raw.columns and "retail_cvd_usd" in raw.columns

    if has_vol:
        raw["large_buy_vol_usd"] = pd.to_numeric(raw.get("large_buy_vol_usd", 0), errors="coerce").fillna(0)
        raw["large_sell_vol_usd"] = pd.to_numeric(raw.get("large_sell_vol_usd", 0), errors="coerce").fillna(0)
    if has_cvd_split:
        raw["large_cvd_usd"] = pd.to_numeric(raw.get("large_cvd_usd", 0), errors="coerce").fillna(0)
        raw["retail_cvd_usd"] = pd.to_numeric(raw.get("retail_cvd_usd", 0), errors="coerce").fillna(0)

    agg = raw["mid_price"].resample(tf_rule).ohlc()
    agg.columns = ["o", "h", "l", "c"]

    join_frames = []
    if has_vol:
        join_frames.append(raw[["large_buy_vol_usd", "large_sell_vol_usd"]].resample(tf_rule).sum())
    if has_cvd_split:
        join_frames.append(raw[["large_cvd_usd", "retail_cvd_usd"]].resample(tf_rule).sum())
    for jf in join_frames:
        agg = agg.join(jf, how="left")

    agg = agg.dropna(subset=["o"])

    result = []
    for dt, row in agg.iterrows():
        o = _sf(row["o"])
        h = _sf(row["h"])
        lo = _sf(row["l"])
        c = _sf(row["c"])
        if o is None:
            continue
        entry: dict[str, Any] = {"unix": int(dt.timestamp()), "o": o, "h": h, "l": lo, "c": c}
        if has_vol:
            bv = _sf(row.get("large_buy_vol_usd", 0)) or 0
            sv = _sf(row.get("large_sell_vol_usd", 0)) or 0
            if bv > 0:
                entry["large_buy"] = bv
            if sv > 0:
                entry["large_sell"] = sv
        if has_cvd_split:
            lc = _sf(row.get("large_cvd_usd", 0)) or 0
            rc = _sf(row.get("retail_cvd_usd", 0)) or 0
            entry["large_cvd_usd"] = lc
            entry["retail_cvd_usd"] = rc
        result.append(entry)
    return result


def _build_walls(csvs: list[Path], now_unix: int) -> list[dict]:
    """Parse wall_events into time-bounded segments (historical/filled only)."""
    if not csvs:
        return []

    dfs = []
    for p in csvs:
        try:
            dfs.append(pd.read_csv(
                p,
                usecols=["timestamp_unix","event_type","side","price","value_usd_M","max_value_usd_M"],
                engine="c",
            ))
        except Exception:
            pass
    if not dfs:
        return []

    df = pd.concat(dfs, ignore_index=True)
    df["timestamp_unix"]  = pd.to_numeric(df["timestamp_unix"],  errors="coerce")
    df["price"]           = pd.to_numeric(df["price"],           errors="coerce")
    df["value_usd_M"]     = pd.to_numeric(df["value_usd_M"],     errors="coerce").fillna(0)
    df["max_value_usd_M"] = pd.to_numeric(df["max_value_usd_M"], errors="coerce").fillna(0)
    df["max_value_usd_M"] = df[["value_usd_M","max_value_usd_M"]].max(axis=1)
    df = df.dropna(subset=["timestamp_unix","price"])
    df["event_type"] = df["event_type"].str.upper()
    df = df.sort_values("timestamp_unix")

    tracked: dict[tuple, dict] = {}
    segments: list[dict] = []

    for row in df.itertuples(index=False):
        t   = int(row.timestamp_unix)
        ev  = row.event_type
        s   = str(row.side).lower()
        px  = float(row.price)
        mv  = float(row.max_value_usd_M)
        val = float(row.value_usd_M)
        key = (px, s)

        if ev == "APPEAR":
            if key not in tracked or not tracked[key]["active"]:
                tracked[key] = {"start": t, "max": mv, "active": True}
        elif key in tracked and tracked[key]["active"]:
            rec = tracked[key]
            if mv > rec["max"]:
                rec["max"] = mv
            if ev in ("FILL", "PULL") or (ev == "SHRINK" and val < 0.1):
                rec["active"] = False
                dur = t - rec["start"]
                if dur >= 60:
                    segments.append({
                        "price":         px,
                        "side":          s,
                        "max_value_usd": round(rec["max"] * 1_000_000, 0),
                        "start_unix":    rec["start"],
                        "end_unix":      t,
                    })

    # Flush active walls (still live)
    for (px, s), rec in tracked.items():
        if rec["active"]:
            dur = now_unix - rec["start"]
            if dur >= 60:
                segments.append({
                    "price":         px,
                    "side":          s,
                    "max_value_usd": round(rec["max"] * 1_000_000, 0),
                    "start_unix":    rec["start"],
                    "end_unix":      now_unix,
                })

    if not segments:
        return []

    # Keep top-10% by max_value_usd, max 300
    vals = sorted((s["max_value_usd"] for s in segments), reverse=True)
    thresh = vals[max(0, int(len(vals) * 0.10) - 1)]
    top_segments = [s for s in segments if s["max_value_usd"] >= thresh]
    # type: ignore
    return top_segments[:300]


# ════════════════════════════════════════════════════════════════════
# HEATMAP endpoint
# ════════════════════════════════════════════════════════════════════

@router.get("/v1/fundamentals/heatmap")
async def get_heatmap(symbol: str = Query("SOLUSDT")):
    cache_key = f"heatmap:{symbol}"
    cached = _cache_get(cache_key)
    if cached:
        return cached

    json_path = _HM_DATA / f"{symbol}.json"
    
    def _exists() -> bool:
        return json_path.exists()
    
    if not await run_in_threadpool(_exists):
        raise HTTPException(404, f"No heatmap data for {symbol}")

    data = await run_in_threadpool(_load_json, json_path)

    # ── 1. Candles from 1m mo_flow data, aggregated to 5m ──
    mof_csvs = await run_in_threadpool(_latest_csvs, _MOF_RAW, symbol, "1m", 3)
    candles  = await run_in_threadpool(_build_ohlc_from_mid, mof_csvs, "5min")

    # ── 2. Forced liquidation events from 5m heatmap CSV ──
    liquidations: list[dict] = []
    heat_csvs = await run_in_threadpool(_latest_csvs, _HM_RAW, symbol, "5m", 3)

    # ── 3. Historical OI from 5m heatmap CSV ──────────────
    oi_history: list[dict] = []

    def _read_liq_csv(p: Path) -> pd.DataFrame | None:
        try:
            return pd.read_csv(
                p,
                usecols=lambda c: c in [
                    "timestamp_unix", "current_price",
                    "forced_liq_long_usd_5m", "forced_liq_short_usd_5m",
                    "oi_usd_B", "oi_delta_5m_pct", "oi_trend",
                ],
                engine="c",
            )
        except Exception:
            return None

    liq_dfs_from_thread = await run_in_threadpool(lambda: [_read_liq_csv(p) for p in heat_csvs])
    liq_dfs = [df for df in liq_dfs_from_thread if df is not None]

    if liq_dfs:
        ldf = pd.concat(liq_dfs, ignore_index=True)
        ldf["timestamp_unix"] = pd.to_numeric(ldf["timestamp_unix"], errors="coerce")
        for col in ["forced_liq_long_usd_5m","forced_liq_short_usd_5m","oi_usd_B","oi_delta_5m_pct"]:
            if col in ldf.columns:
                ldf[col] = pd.to_numeric(ldf[col], errors="coerce").fillna(0)
        ldf = ldf.dropna(subset=["timestamp_unix"]).sort_values("timestamp_unix")

        for row in ldf.itertuples(index=False):
            ts = int(row.timestamp_unix)

            # Liquidation events (non-zero only)
            ll = float(getattr(row, "forced_liq_long_usd_5m",  0) or 0)
            ls = float(getattr(row, "forced_liq_short_usd_5m", 0) or 0)
            if ll > 0 or ls > 0:
                liquidations.append({"unix": ts, "long_usd": ll, "short_usd": ls})

            # OI history (every bar)
            oi_b = _sf(getattr(row, "oi_usd_B", None))
            oi_d = _sf(getattr(row, "oi_delta_5m_pct", None))
            oi_t = getattr(row, "oi_trend", "")
            if oi_b is not None:
                oi_history.append({
                    "unix":       ts,
                    "oi_b":       oi_b,
                    "delta_pct":  oi_d,
                    "trend":      str(oi_t) if oi_t else "",
                })

    # ── 4. Clusters from JSON ───────────────────────────────
    all_clusters: list[dict] = []
    for cl in data.get("long_clusters", []):
        all_clusters.append({"price": cl["price"], "notional_usd": cl["notional_usd"], "type": "LONG"})
    for cl in data.get("short_clusters", []):
        all_clusters.append({"price": cl["price"], "notional_usd": cl["notional_usd"], "type": "SHORT"})

    # Merge top/bottom magnets into clusters with epsilon deduplication
    for mg in data.get("top_3_magnets", []) + data.get("bottom_3_magnets", []):
        mg_px = mg.get("price")
        if mg_px is None: continue
        
        # Check if this price is already represented (with small epsilon)
        if not any(abs(c["price"] - mg_px) < 0.0001 for c in all_clusters):
            is_short = "SHORT_LIQ" in str(mg.get("type", ""))
            all_clusters.append({
                "price":        mg_px,
                "notional_usd": mg.get("notional_usd", 0),
                "type":         "SHORT" if is_short else "LONG",
            })
    
    # Final pass: absolute deduplication by price to ensure NO repeats
    seen_prices = set()
    cleaned_clusters = []
    for c in all_clusters:
        px_round = round(c["price"], 4)
        if px_round not in seen_prices:
            seen_prices.add(px_round)
            cleaned_clusters.append(c)
    all_clusters = cleaned_clusters

    payload = {
        "symbol":          symbol,
        "current_price":   data.get("current_price"),
        "timestamp":       data.get("timestamp"),
        "clusters":        all_clusters,
        "candles":         candles,
        "liquidations":    liquidations,
        "oi_history":      oi_history,          # NEW — for OI chart
        "magnet_score":    data.get("magnet_score"),
        "dominant_side":   data.get("dominant_side"),
        "in_play_count":   data.get("in_play_cluster_count"),
        "oi_usd":          data.get("current_oi_usd"),
        "oi_trend":        data.get("oi_trend"),
        "long_ratio":      data.get("long_ratio"),
        "short_ratio":     data.get("short_ratio"),
        "top_long_ratio":  data.get("top_long_ratio"),
        "top_short_ratio": data.get("top_short_ratio"),
        "ls_divergence":   data.get("ls_divergence"),
        "upward_pull":     data.get("upward_pull_intensity"),
        "downward_pull":   data.get("downward_pull_intensity"),
        "net_pull":        data.get("net_pull_intensity"),
        "nearest_top":     data.get("nearest_top_magnet"),
        "nearest_bottom":  data.get("nearest_bottom_magnet"),
        "top_3_magnets":   data.get("top_3_magnets", []),
        "bottom_3_magnets":data.get("bottom_3_magnets", []),
    }

    _cache_set(cache_key, payload)
    return payload


# ════════════════════════════════════════════════════════════════════
# ORDERFLOW endpoint
# ════════════════════════════════════════════════════════════════════

@router.get("/v1/fundamentals/orderflow")
async def get_orderflow(symbol: str = Query("SOLUSDT")):
    cache_key = f"orderflow:{symbol}"
    cached = _cache_get(cache_key)
    if cached:
        return cached

    json_path = _WOF_DATA / f"{symbol}.json"
    
    def _exists() -> bool:
        return json_path.exists()
        
    if not await run_in_threadpool(_exists):
        raise HTTPException(404, f"No orderflow data for {symbol}")

    data     = await run_in_threadpool(_load_json, json_path)
    now_unix = int(time.time())

    # ── 1. Historical wall segments from events CSV ──────────────
    # Use the SAME date range as the candle data to ensure overlap.
    event_csvs = await run_in_threadpool(_latest_csvs, _WOF_EVENTS, symbol, "events", 2)
    wall_history = await run_in_threadpool(_build_walls, event_csvs, now_unix)

    # ── 2. 15m OHLC candles from 1m mo_flow (same date as events) ─
    # Use same number of days as the events CSV (1 day)
    mof_csvs = await run_in_threadpool(_latest_csvs, _MOF_RAW, symbol, "1m", 4)
    candles  = await run_in_threadpool(_build_ohlc_from_mid, mof_csvs, "15min")

    # ── 3. DOM from JSON (live snapshot) ──────────────────────────
    def _age_fmt(age_min: float) -> str:
        age_min = float(age_min or 0)
        d = int(age_min // 1440); h = int((age_min % 1440) // 60); m = int(age_min % 60)
        if d: return f"{d}D {h}H"
        if h: return f"{h}H {m}M"
        return f"{m}M"

    def _fmt_wall(w: dict, side: str) -> dict:
        age = w.get("duration_minutes", 0) or 0
        return {
            "price":         w.get("price"),
            "value_usd":     w.get("value_usd") or w.get("notional_usd"),
            "max_value_usd": w.get("max_value_usd") or w.get("value_usd"),
            "side":          side,
            "first_seen":    w.get("first_seen"),
            "filled":        w.get("filled", False),
            "age_min":       age,
            "age_fmt":       _age_fmt(age),
            "persistence":   w.get("persistence_score", 1.0),
            "refills":       w.get("refill_count", 0),
            "distance_pct":  w.get("distance_pct"),
            "above_mid":     w.get("above_mid"),
        }

    dom_walls = (
        [_fmt_wall(w, "bid") for w in data.get("bid_walls", [])] +
        [_fmt_wall(w, "ask") for w in data.get("ask_walls", [])]
    )

    summary = {
        "mid_price":        data.get("mid_price"),
        "whale_score":      data.get("whale_score"),
        "bias":             data.get("bias"),
        "ob_pressure":      data.get("ob_pressure_score"),
        "ob_shift":         data.get("ob_sudden_shift", False),
        "wcvd_score":       data.get("whale_cvd_score"),
        "imbalance_trend":  data.get("imbalance_trend"),
        "best_bid_wall":    data.get("best_bid_wall"),
        "best_ask_wall":    data.get("best_ask_wall"),
        "active_bid_walls": data.get("active_bid_walls"),
        "active_ask_walls": data.get("active_ask_walls"),
        # OB liquidity totals
        "ob_bid_usd":       data.get("ob_bid_usd"),
        "ob_ask_usd":       data.get("ob_ask_usd"),
        "ob_bid_ask_ratio": data.get("ob_bid_ask_ratio"),
        "ob_spoof_levels":  data.get("ob_spoof_levels"),
    }

    # ── 4. Multi-TF CVD from mo_flow/data JSON ──────────────────
    mof_data_path = _MOF_DATA / f"{symbol}.json"
    tf_pressure     = {}
    momentum_stack  = {}
    trajectory      = {}
    acceleration    = {}
    divergence      = {}
    
    def _mof_exists() -> bool:
        return mof_data_path.exists()
        
    if await run_in_threadpool(_mof_exists):
        try:
            mof = await run_in_threadpool(_load_json, mof_data_path)
            tf_pressure    = mof.get("tf_pressure",    {})
            momentum_stack = mof.get("momentum_stack", {})
            trajectory     = mof.get("trajectory",     {})
            acceleration   = mof.get("acceleration",   {})
            divergence     = mof.get("divergence",     {})
        except Exception:
            pass

    # Candle date coverage info (for debugging time-overlap issues)
    candle_coverage = {
        "start_unix": candles[0]["unix"]  if candles else None,
        "end_unix":   candles[-1]["unix"] if candles else None,
        "bars":       len(candles),
    }
    wall_coverage = {
        "start_unix": wall_history[0]["start_unix"]  if wall_history else None,
        "end_unix":   wall_history[-1]["end_unix"]   if wall_history else None,
        "count":      len(wall_history),
    }

    payload = {
        "symbol":          symbol,
        "candles":         candles,
        "wall_history":    wall_history,
        "dom_walls":       dom_walls,
        "summary":         summary,
        "candle_coverage": candle_coverage,    # diagnostic
        "wall_coverage":   wall_coverage,      # diagnostic
        # Multi-TF CVD panel data
        "tf_pressure":     tf_pressure,
        "momentum_stack":  momentum_stack,
        "trajectory":      trajectory,
        "acceleration":    acceleration,
        "divergence":      divergence,
    }

    _cache_set(cache_key, payload)
    return payload


@router.get("/v1/fundamentals/trade-overlays")
async def get_trade_overlays(
    symbol: str = Query("SOLUSDT"),
    timeframe: str = Query("15m"),
    lookback_days: int = Query(3, ge=1, le=14),
):
    cache_key = f"trade_overlays:{symbol}:{timeframe}:{lookback_days}"
    cached = _cache_get(cache_key)
    if cached:
        return cached

    def _compute() -> dict:
        trades = trade_service.get_trades_lookback(
            symbol=symbol.upper(),
            timeframe=timeframe,
            lookback_days=lookback_days,
        )
        return {
            "symbol": symbol.upper(),
            "timeframe": timeframe,
            "lookback_days": lookback_days,
            "count": len(trades),
            "trades": trades,
        }

    payload = await run_in_threadpool(_compute)
    _cache_set(cache_key, payload)
    return payload