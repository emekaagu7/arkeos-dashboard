import { useEffect, useRef, useState, useCallback } from "react";
import type { PortfolioTrade } from "../types/portfolio";

const POLL_MS = 30_000;

/* ── Heatmap types ──────────────────────────────────────────────── */
export type HeatmapCluster = {
  price: number;
  notional_usd: number;
  type: "LONG" | "SHORT";
  crossUnix?: number | null;
};

export type HeatmapCandle = {
  unix: number;
  o: number; h: number; l: number; c: number;
};

export type HeatmapLiquidation = {
  unix: number;
  long_usd: number;
  short_usd: number;
};

export type OiPoint = {
  unix: number;
  oi_b: number;
  delta_pct: number | null;
  trend: string;
};

export type HeatmapMagnet = {
  price: number;
  notional_usd: number;
  distance_pct: number;
  pull_intensity?: number;
  type?: string;
};

export type HeatmapData = {
  symbol: string;
  current_price: number | null;
  timestamp: string;
  clusters: HeatmapCluster[];
  candles: HeatmapCandle[];
  liquidations: HeatmapLiquidation[];
  oi_history: OiPoint[];          // NEW
  magnet_score: number | null;
  dominant_side: string;
  in_play_count: number;
  oi_usd: number | null;
  oi_trend: string;
  long_ratio: number | null;
  short_ratio: number | null;
  top_long_ratio: number | null;
  top_short_ratio: number | null;
  ls_divergence: number | null;
  upward_pull: number | null;
  downward_pull: number | null;
  net_pull: number | null;
  nearest_top: HeatmapMagnet | null;
  nearest_bottom: HeatmapMagnet | null;
  top_3_magnets: HeatmapMagnet[];
  bottom_3_magnets: HeatmapMagnet[];
};

/* ── Orderflow types ────────────────────────────────────────────── */
export type WallSegment = {
  price: number;
  side: "bid" | "ask";
  max_value_usd: number;
  start_unix: number;
  end_unix: number;
};

export type DomWall = {
  price: number;
  value_usd: number | null;
  max_value_usd: number | null;
  side: "bid" | "ask";
  first_seen: string | null;
  filled: boolean;
  age_min: number;
  age_fmt: string;
  persistence: number;
  refills: number;
  distance_pct: number | null;
  above_mid: boolean | null;
};

export type OFCandle = {
  unix: number;
  o: number; h: number; l: number; c: number;
  large_buy?: number;
  large_sell?: number;
  /** Sum of large-order CVD within this bar (from mo_flow 1m split) */
  large_cvd_usd?: number;
  /** Sum of retail CVD within this bar */
  retail_cvd_usd?: number;
};

export type OrderflowSummary = {
  mid_price: number | null;
  whale_score: number | null;
  bias: string;
  ob_pressure: number | null;
  ob_shift: boolean;
  wcvd_score: number | null;
  imbalance_trend: string;
  best_bid_wall: Record<string, unknown> | null;
  best_ask_wall: Record<string, unknown> | null;
  active_bid_walls: number | null;
  active_ask_walls: number | null;
  // OB liquidity totals
  ob_bid_usd: number | null;
  ob_ask_usd: number | null;
  ob_bid_ask_ratio: number | null;
  ob_spoof_levels: number | null;
};

export type TfPressureBucket = {
  buy_volume_usd: number;
  sell_volume_usd: number;
  cvd_usd: number;
  total_volume_usd: number;
  imbalance: number;
  bucket_count: number;
};

export type TfPressure = {
  "5m"?: TfPressureBucket;
  "15m"?: TfPressureBucket;
  "30m"?: TfPressureBucket;
  "1h"?: TfPressureBucket;
  "4h"?: TfPressureBucket;
};

export type MomentumStack = {
  verdict: string;
  weighted_imb: number;
  pos_tf_count: number;
  imb_5m: number;
  imb_15m: number;
  imb_30m: number;
  imb_1h: number;
  imb_4h: number;
};

export type Trajectory = {
  slope_15m: number;
  slope_1h: number;
  verdict_15m: string;
  verdict_1h: string;
  aligned: boolean;
};

export type Acceleration = {
  cvd_accel_usd_per_min: number;
  relative_accel: number;
  interpretation: string;
  is_high_density: boolean;
};

export type CoverageDiag = {
  start_unix: number | null;
  end_unix: number | null;
  bars?: number;
  count?: number;
};

export type OrderflowData = {
  symbol: string;
  candles: OFCandle[];
  wall_history: WallSegment[];
  dom_walls: DomWall[];
  summary: OrderflowSummary;
  candle_coverage: CoverageDiag;
  wall_coverage: CoverageDiag;
  // Multi-TF CVD
  tf_pressure: TfPressure;
  momentum_stack: MomentumStack | null;
  trajectory: Trajectory | null;
  acceleration: Acceleration | null;
};

export type TradeOverlaysResponse = {
  symbol: string;
  timeframe: string;
  lookback_days: number;
  count: number;
  trades: PortfolioTrade[];
};

/* ── Hook ───────────────────────────────────────────────────────── */
export function useFundamentals(symbol: string) {
  const [heatmap, setHeatmap] = useState<HeatmapData | null>(null);
  const [orderflow, setOrderflow] = useState<OrderflowData | null>(null);
  const [tradeOverlays, setTradeOverlays] = useState<PortfolioTrade[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const mountedRef = useRef(true);

  const fetchAll = useCallback(async (sig: AbortSignal) => {
    try {
      // Sequential: heatmap first (lighter), orderflow second (heavier CSV)
      const hRes = await fetch(
        `/api/v1/fundamentals/heatmap?symbol=${encodeURIComponent(symbol)}`,
        { signal: sig }
      );
      if (!hRes.ok) throw new Error(`Heatmap ${hRes.status}`);
      const hData = (await hRes.json()) as HeatmapData;
      if (mountedRef.current) setHeatmap(hData);

      const oRes = await fetch(
        `/api/v1/fundamentals/orderflow?symbol=${encodeURIComponent(symbol)}`,
        { signal: sig }
      );
      if (!oRes.ok) throw new Error(`Orderflow ${oRes.status}`);
      const oData = (await oRes.json()) as OrderflowData;
      if (mountedRef.current) {
        setOrderflow(oData);
        // Log coverage mismatch for debugging
        if (import.meta.env.DEV) {
          const cc = oData.candle_coverage;
          const wc = oData.wall_coverage;
          if (cc.start_unix && wc.start_unix) {
            const overlap = cc.end_unix != null && wc.end_unix != null &&
              cc.start_unix <= wc.end_unix && wc.start_unix <= cc.end_unix;
            if (!overlap) {
              console.warn("[Fundamentals] Candle/wall date mismatch:", cc, wc);
            }
          }
        }
      }

      const tRes = await fetch(
        `/api/v1/fundamentals/trade-overlays?symbol=${encodeURIComponent(symbol)}&timeframe=15m&lookback_days=3`,
        { signal: sig }
      );
      if (!tRes.ok) throw new Error(`Trade overlays ${tRes.status}`);
      const tData = (await tRes.json()) as TradeOverlaysResponse;
      if (mountedRef.current) setTradeOverlays(tData.trades ?? []);

      if (mountedRef.current) setError(null);
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      if (mountedRef.current) setError(e instanceof Error ? e.message : "Unknown error");
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, [symbol]);

  useEffect(() => {
    mountedRef.current = true;
    if (abortRef.current) abortRef.current.abort();
    if (timerRef.current) clearInterval(timerRef.current);

    setLoading(true);
    setError(null);

    const ctrl = new AbortController();
    abortRef.current = ctrl;
    fetchAll(ctrl.signal);

    timerRef.current = setInterval(() => {
      const c = new AbortController();
      abortRef.current = c;
      fetchAll(c.signal);
    }, POLL_MS);

    return () => {
      mountedRef.current = false;
      ctrl.abort();
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [symbol, fetchAll]);

  return { heatmap, orderflow, tradeOverlays, loading, error };
}