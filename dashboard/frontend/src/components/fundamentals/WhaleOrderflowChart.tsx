/**
 * WhaleOrderflowChart — Redesigned with:
 *  1. Clean Bid/Ask liquidity header bar
 *  2. Large vs retail CVD divergence (rolling Z) below chart — from mo_flow split columns
 *  3. Coinglass-style DOM panel — depth bars, peak size, persistence dot
 */
import { useEffect, useRef, useCallback, useMemo, useState } from "react";
import {
  createChart,
  CandlestickSeries,
  ColorType,
  LineStyle,
  CrosshairMode,
  createSeriesMarkers,
} from "lightweight-charts";
import type {
  IChartApi,
  ISeriesApi,
  Time,
  SeriesMarker,
} from "lightweight-charts";

import type { OrderflowData, DomWall, WallSegment } from "../../hooks/useFundamentals";
import type { PortfolioTrade } from "../../types/portfolio";
import { MultiTfCvdPanel } from "./MultiTfCvdPanel";
import { HeroOverlayLayer } from "../HeroOverlayLayer";

/* ═══════════════════════════════════════════════════════════════════
   FORMAT HELPERS
   ═══════════════════════════════════════════════════════════════════ */
function fmtUsd(v: number | null | undefined): string {
  if (v == null) return "—";
  const a = Math.abs(v);
  if (a >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `$${(v / 1e6).toFixed(2)}M`;
  if (a >= 1e3) return `$${(v / 1e3).toFixed(1)}K`;
  return `$${v.toFixed(0)}`;
}

function fmtUsdCompact(v: number | null | undefined): string {
  if (v == null) return "—";
  const a = Math.abs(v);
  if (a >= 1e9) return `${(v / 1e9).toFixed(1)}B`;
  if (a >= 1e6) return `${(v / 1e6).toFixed(1)}M`;
  if (a >= 1e3) return `${(v / 1e3).toFixed(0)}K`;
  return `${v.toFixed(0)}`;
}

function toUnixSeconds(value: string | null): number | null {
  if (!value) return null;
  const ms = new Date(value).getTime();
  if (!Number.isFinite(ms)) return null;
  return Math.floor(ms / 1000);
}

function snapToNearestCandleTime(
  timeSec: number,
  candleTimes: number[],
  maxDistanceSec: number
): number | null {
  if (!candleTimes.length) return null;
  let best = candleTimes[0];
  let bestDist = Math.abs(candleTimes[0] - timeSec);
  for (let i = 1; i < candleTimes.length; i++) {
    const d = Math.abs(candleTimes[i] - timeSec);
    if (d < bestDist) {
      bestDist = d;
      best = candleTimes[i];
    }
  }
  return bestDist <= maxDistanceSec ? best : null;
}

function isLongSide(side: string | null): boolean {
  const s = (side ?? "").toLowerCase();
  return s === "long" || s === "buy";
}

/* ═══════════════════════════════════════════════════════════════════
   CLEAN BID/ASK HEADER BAR
   ═══════════════════════════════════════════════════════════════════ */
function LiquidityBar({ symbol, candleCount, bidUsd, askUsd, pressure, spoofLevels }: {
  symbol: string;
  candleCount: number;
  bidUsd: number | null;
  askUsd: number | null;
  pressure: number | null;
  spoofLevels: number | null;
}) {
  const bid = bidUsd ?? 0;
  const ask = askUsd ?? 0;
  const total = bid + ask;
  const bidPct = total > 0 ? (bid / total) * 100 : 50;
  const askPct = total > 0 ? (ask / total) * 100 : 50;
  const pres = pressure ?? 50;
  const presColor = pres >= 60 ? "#22c55e" : pres <= 40 ? "#f87171" : "#9aa4b2";

  return (
    <div className="dash-hero-head" style={{ flexShrink: 0, borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
      <div>
        <div className="dash-hero-head-title">Whale Orderflow · Institutional DOM</div>
        <div className="dash-hero-head-sub">
          {symbol} · 15m · {candleCount} bars · split CVD + Z-score panel below
        </div>
        {/* ── Marker legend ── */}
        <div style={{ display: "flex", alignItems: "center", gap: 14, marginTop: 6 }}>
          <span style={{ fontSize: 9, color: "rgba(250,250,247,0.38)", letterSpacing: "0.08em", textTransform: "uppercase" }}>Markers:</span>
          <span style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 10, color: "#d4af5e" }}>
            <span style={{ fontSize: 12 }}>▲</span> Whale Print (top 3%)
          </span>
          <span style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 10, color: "#22c55e" }}>
            <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#22c55e", display: "inline-block" }} /> Block Trade (top 10%)
          </span>
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: "32px" }}>
        {/* Bid/Ask split */}
        <div style={{ display: "flex", flexDirection: "column", gap: "5px", minWidth: "280px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "10px", letterSpacing: "0.1em" }}>
            <span style={{ color: "#4ade80", fontWeight: 700 }}>BID {fmtUsdCompact(bidUsd)}</span>
            <span style={{ color: "rgba(250,250,247,0.38)", fontSize: 9 }}>WHALE LIQUIDITY</span>
            <span style={{ color: "#f87171", fontWeight: 700 }}>ASK {fmtUsdCompact(askUsd)}</span>
          </div>
          <div style={{ display: "flex", height: "6px", borderRadius: "3px", overflow: "hidden", background: "rgba(255,255,255,0.08)" }}>
            <div style={{ width: `${bidPct}%`, background: "linear-gradient(90deg, #15803d, #4ade80)", transition: "width 0.5s ease" }} />
            <div style={{ width: `${askPct}%`, background: "linear-gradient(90deg, #dc2626, #f87171)", marginLeft: "auto", transition: "width 0.5s ease" }} />
          </div>
        </div>

        {/* OB Pressure */}
        <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
          <span style={{ fontSize: "9px", color: "rgba(250,250,247,0.42)", letterSpacing: "0.12em" }}>OB PRESSURE</span>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <div style={{ width: "80px", height: "4px", background: "rgba(255,255,255,0.08)", borderRadius: "2px", overflow: "hidden" }}>
              <div style={{ width: `${Math.min(100, pres)}%`, height: "100%", background: presColor, transition: "width 0.4s" }} />
            </div>
            <span style={{ fontSize: "12px", fontWeight: 700, color: presColor, fontFamily: "var(--t-font-mono, monospace)" }}>{pres.toFixed(1)}</span>
          </div>
        </div>

        {/* Spoof badge */}
        {spoofLevels != null && spoofLevels > 0 && (
          <div style={{ fontSize: "10px", fontWeight: 700, color: "var(--t-amber,#fbbf24)", background: "rgba(251,191,36,0.1)", border: "1px solid rgba(251,191,36,0.25)", borderRadius: "6px", padding: "4px 10px" }}>
            {spoofLevels} spoofed
          </div>
        )}
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════
   COINGLASS-STYLE DOM PANEL
   ═══════════════════════════════════════════════════════════════════ */
type GroupedWall = {
  price: number;
  side: "bid" | "ask";
  value_usd: number;
  max_value_usd: number;
  age_min: number;
  persistence: number;
  filled: boolean;
  distance_pct: number | null;
  refills: number;
};

function groupWalls(walls: DomWall[]): GroupedWall[] {
  const map = new Map<string, GroupedWall>();
  for (const w of walls) {
    const key = `${w.price}_${w.side}`;
    const existing = map.get(key);
    const mv = w.max_value_usd ?? 0;
    const cur = w.value_usd ?? 0;
    if (!existing || mv > existing.max_value_usd) {
      map.set(key, {
        price: w.price,
        side: w.side,
        value_usd: cur,
        max_value_usd: mv,
        age_min: w.age_min,
        persistence: w.persistence,
        filled: w.filled,
        distance_pct: w.distance_pct,
        refills: w.refills,
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => b.price - a.price);
}

function DomPanel({ walls, summary }: { walls: DomWall[]; summary: OrderflowData["summary"] }) {
  const grouped = groupWalls(walls);
  const midPrice = summary.mid_price ?? 0;

  const asks = grouped.filter(w => w.side === "ask" && !w.filled).slice(0, 10).reverse(); // nearest ask at bottom
  const bids = grouped.filter(w => w.side === "bid" && !w.filled).slice(0, 10);

  const allWalls = [...asks, ...bids];
  const maxPeak = allWalls.reduce((m, w) => Math.max(m, w.max_value_usd), 0);

  const bestAsk = summary.best_ask_wall as (Record<string, unknown> | null);
  const bestBid = summary.best_bid_wall as (Record<string, unknown> | null);

  const renderRow = (w: GroupedWall, isAsk: boolean) => {
    const barW = maxPeak > 0 ? Math.min(100, (w.max_value_usd / maxPeak) * 100) : 0;
    const highPersist = w.persistence >= 0.9;
    const color = isAsk ? "#f87171" : "#22c55e";
    const barColor = isAsk ? "rgba(239,83,80,0.18)" : "rgba(38,166,154,0.18)";

    return (
      <div
        key={`${w.price}-${w.side}`}
        style={{
          position: "relative",
          display: "flex",
          alignItems: "center",
          gap: "8px",
          padding: "4px 10px",
          fontSize: "11px",
          fontFamily: "var(--dash-font-mono)",
          borderBottom: "1px solid rgba(255,255,255,0.02)",
        }}
      >
        {/* Depth bar background */}
        <div style={{
          position: "absolute",
          inset: 0,
          width: `${barW}%`,
          background: barColor,
          ...(isAsk ? { left: "auto", right: 0 } : {}),
        }} />
        {/* Persistence dot */}
        <span style={{ color: highPersist ? color : "rgba(250,250,247,0.25)", fontSize: "8px", zIndex: 1, flexShrink: 0 }}>
          {highPersist ? "●" : "○"}
        </span>
        {/* Price */}
        <span style={{ color, fontWeight: 700, zIndex: 1, minWidth: "48px" }}>${w.price.toFixed(2)}</span>
        {/* Peak size */}
        <span style={{ color: "rgba(250,250,247,0.72)", zIndex: 1, flex: 1 }}>{fmtUsd(w.max_value_usd)}</span>
        {/* Distance */}
        {w.distance_pct != null && (
          <span style={{ color: "rgba(250,250,247,0.38)", fontSize: "9px", zIndex: 1 }}>
            {isAsk ? "+" : "-"}{Math.abs(w.distance_pct).toFixed(1)}%
          </span>
        )}
        {/* Refills badge */}
        {w.refills > 5 && (
          <span style={{ fontSize: "8px", color: "var(--t-amber,#fbbf24)", zIndex: 1 }}>{w.refills}↺</span>
        )}
      </div>
    );
  };

  return (
    <div className="whale-dom-panel" style={{ display: "flex", flexDirection: "column", overflow: "hidden" }}>
      {/* Header */}
      <div style={{ padding: "10px 12px 6px", borderBottom: "1px solid rgba(255,255,255,0.08)", flexShrink: 0 }}>
        <div style={{ fontSize: "11px", fontWeight: 700, letterSpacing: "0.1em", color: "rgba(250,250,247,0.55)" }}>WHALE WALLS</div>
        <div style={{ fontSize: "9px", color: "rgba(250,250,247,0.28)", marginTop: "2px" }}>
          {(summary.active_bid_walls ?? 0) + (summary.active_ask_walls ?? 0)} active · {summary.ob_spoof_levels ?? 0} spoofed
        </div>
      </div>

      {/* Best ASK badge */}
      {bestAsk && (
        <div style={{ padding: "6px 10px", background: "rgba(239,83,80,0.08)", borderBottom: "1px solid rgba(239,83,80,0.15)", flexShrink: 0 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: "9px", color: "#f87171", letterSpacing: "0.12em", fontWeight: 700 }}>TOP ASK</span>
            <span style={{ fontSize: "13px", fontWeight: 800, color: "#f87171", fontFamily: "var(--t-font-mono, monospace)" }}>
              ${Number(bestAsk.price).toFixed(2)}
            </span>
          </div>
          <div style={{ fontSize: "9px", color: "rgba(250,250,247,0.50)", marginTop: "2px" }}>
            {fmtUsd(Number(bestAsk.value_usd ?? 0))} · peak {fmtUsd(Number(bestAsk.max_value_usd ?? 0))}
          </div>
        </div>
      )}

      {/* Wall list */}
      <div style={{ flex: 1, overflowY: "auto" }}>
        {/* ASK rows (asks shown top, nearest at bottom toward mid) */}
        {asks.map(w => renderRow(w, true))}

        {/* Mid separator */}
        <div style={{ display: "flex", alignItems: "center", gap: "8px", padding: "5px 10px", background: "rgba(255,255,255,0.03)", borderTop: "1px solid rgba(255,255,255,0.08)", borderBottom: "1px solid rgba(255,255,255,0.08)", flexShrink: 0 }}>
          <span style={{ flex: 1, height: "1px", background: "rgba(255,255,255,0.10)" }} />
          <span style={{ fontSize: "11px", fontWeight: 700, color: "rgba(250,250,247,0.92)", fontFamily: "var(--t-font-mono, monospace)" }}>
            {midPrice > 0 ? `$${midPrice.toFixed(2)}` : "—"}
          </span>
          <span style={{ flex: 1, height: "1px", background: "rgba(255,255,255,0.10)" }} />
        </div>

        {/* BID rows */}
        {bids.map(w => renderRow(w, false))}
      </div>

      {/* Best BID badge */}
      {bestBid && (
        <div style={{ padding: "6px 10px", background: "rgba(74,222,128,0.06)", borderTop: "1px solid rgba(74,222,128,0.15)", flexShrink: 0 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: "9px", color: "#4ade80", letterSpacing: "0.12em", fontWeight: 700 }}>TOP BID</span>
            <span style={{ fontSize: "13px", fontWeight: 800, color: "#4ade80", fontFamily: "var(--t-font-mono, monospace)" }}>
              ${Number(bestBid.price).toFixed(2)}
            </span>
          </div>
          <div style={{ fontSize: "9px", color: "rgba(250,250,247,0.50)", marginTop: "2px" }}>
            {fmtUsd(Number(bestBid.value_usd ?? 0))} · peak {fmtUsd(Number(bestBid.max_value_usd ?? 0))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════
   HISTORICAL AND ACTIVE WALL SVG OVERLAY
   ═══════════════════════════════════════════════════════════════════ */
type WallRect = { 
  x1: number; x2: number; y: number; h: number; 
  color: string; opacity: number; 
  label?: string; dashed?: boolean;
};

type OverlayGeometry = {
  entryX: number;
  entryY: number;
  exitX: number | null;
  exitY: number | null;
  slY: number | null;
  tpY: number | null;
  isLong: boolean;
  entryPrice: number;
  sl: number | null;
  tp: number | null;
};

function HistoricalWallOverlay({ rects, width, height }: { rects: WallRect[]; width: number; height: number }) {
  if (!rects.length) return null;
  return (
    <svg width={width} height={height} style={{ position: "absolute", inset: 0, pointerEvents: "none", zIndex: 2 }}>
      {rects.map((r, i) => {
        const x = Math.max(0, Math.min(r.x1, r.x2));
        const w = Math.max(1, Math.abs(r.x2 - r.x1));
        return (
          <g key={i}>
            {r.dashed ? (
              <line x1={x} y1={r.y} x2={x + w} y2={r.y} stroke={r.color} strokeWidth={r.h} strokeDasharray="4 4" opacity={r.opacity} />
            ) : (
              <rect x={x} y={r.y - r.h / 2} width={w} height={Math.max(r.h, 2)} fill={r.color} opacity={r.opacity} rx={1} />
            )}
            {r.label && (
              <text x={x + w - 4} y={r.y - r.h / 2 - 3} fill={r.color} fontSize="10" fontWeight="bold" textAnchor="end" opacity={0.9} style={{ textShadow: "0px 1px 2px rgba(0,0,0,0.8)" }}>
                {r.label}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

function buildTradeOverlayGeometry(
  chart: IChartApi,
  candleSeries: ISeriesApi<"Candlestick">,
  trades: PortfolioTrade[],
  symbol: string,
  candleTimes: number[],
  maxDistanceSec: number
): OverlayGeometry[] {
  const timeScale = chart.timeScale();
  const normSymbol = symbol.toUpperCase();
  const result: OverlayGeometry[] = [];

  for (const t of trades) {
    if ((t.symbol ?? "").toUpperCase() !== normSymbol) continue;
    if (t.entry_price == null || !Number.isFinite(t.entry_price)) continue;

    const rawEntry = toUnixSeconds(t.entry_time);
    if (rawEntry == null) continue;
    const entryTime = snapToNearestCandleTime(rawEntry, candleTimes, maxDistanceSec);
    if (entryTime == null) continue;

    const entryX = timeScale.timeToCoordinate(entryTime as Time);
    const entryY = candleSeries.priceToCoordinate(t.entry_price);
    if (entryX == null || entryY == null) continue;

    const rawExit = toUnixSeconds(t.exit_time);
    const exitTime = rawExit != null ? snapToNearestCandleTime(rawExit, candleTimes, maxDistanceSec) : null;
    const exitX = exitTime != null ? timeScale.timeToCoordinate(exitTime as Time) : null;
    const exitY = t.exit_price != null ? candleSeries.priceToCoordinate(t.exit_price) : null;
    const slY = t.sl != null ? candleSeries.priceToCoordinate(t.sl) : null;
    const tpY = t.tp != null ? candleSeries.priceToCoordinate(t.tp) : null;

    result.push({
      entryX,
      entryY,
      exitX: exitX ?? null,
      exitY: exitY ?? null,
      slY: slY ?? null,
      tpY: tpY ?? null,
      isLong: isLongSide(t.side),
      entryPrice: t.entry_price,
      sl: t.sl ?? null,
      tp: t.tp ?? null,
    });
  }

  // keep chart readable + cheap
  return result.slice(-50);
}

/* ═══════════════════════════════════════════════════════════════════
   MAIN COMPONENT
   ═══════════════════════════════════════════════════════════════════ */
type Props = { data: OrderflowData | null; loading: boolean };

type ExtendedProps = Props & {
  trades?: PortfolioTrade[];
  symbol?: string;
};

export function WhaleOrderflowChart({ data, loading, trades = [], symbol }: ExtendedProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<HTMLDivElement>(null);
  const apiRef = useRef<IChartApi | null>(null);
  const candleRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const wallsRef = useRef<WallSegment[]>([]);
  const activeGroupedRef = useRef<GroupedWall[]>([]);
  const [histRects, setHistRects] = useState<WallRect[]>([]);
  const [chartSize, setChartSize] = useState({ w: 900, h: 460 });
  const [overlayGeometry, setOverlayGeometry] = useState<OverlayGeometry[]>([]);
  const candleTimes = useMemo(() => (data?.candles ?? []).map((c) => c.unix), [data?.candles]);
  const candleStepSec = useMemo(() => {
    if (candleTimes.length < 2) return 900;
    let minStep = Infinity;
    for (let i = 1; i < candleTimes.length; i++) {
      const d = candleTimes[i] - candleTimes[i - 1];
      if (d > 0 && d < minStep) minStep = d;
    }
    return Number.isFinite(minStep) ? minStep : 900;
  }, [candleTimes]);
  const tradeOverlays = useMemo(
    () => trades.filter((t) => (t.symbol ?? "").toUpperCase() === (symbol ?? data?.symbol ?? "").toUpperCase()),
    [trades, symbol, data?.symbol]
  );

  const computeHistRects = useCallback(() => {
    const chart = apiRef.current;
    const series = candleRef.current;
    if (!chart || !series) { setHistRects([]); return; }
    
    const ts = chart.timeScale();
    const rects: WallRect[] = [];
    const chartW = wrapRef.current?.clientWidth ?? chartSize.w;
    
    // Price scale width is usually around 55px
    const PRICE_SCALE_W = 55;
    const rightEdgeX = chartW - PRICE_SCALE_W;

    // Determine the anchor coordinate for "now" (last actual candle)
    let lastX = 0;
    const cd = series.data();
    if (cd.length > 0) {
      const coord = ts.timeToCoordinate(cd[cd.length - 1].time);
      if (coord) lastX = coord;
    }
    
    // 1. Process Historical Filled Walls
    for (const w of wallsRef.current) {
      const isActive = w.end_unix >= Date.now() / 1000 - 120;
      if (isActive) continue;
      const y = series.priceToCoordinate(w.price);
      if (y == null || !isFinite(y as number)) continue;
      let x1 = ts.timeToCoordinate(w.start_unix as Time);
      let x2 = ts.timeToCoordinate(w.end_unix as Time);
      if (x1 == null && x2 == null) continue;
      
      if (x1 == null) x1 = 0 as any;
      if (x2 == null) x2 = rightEdgeX as any;
      
      const isBid = w.side === "bid";
      const mv = w.max_value_usd;
      const opacity = mv > 3_000_000 ? 0.7 : mv > 1_000_000 ? 0.55 : 0.4;
      const h = mv > 3_000_000 ? 6 : mv > 1_000_000 ? 4 : 3;
      const color = isBid ? "rgba(21,128,61,1)" : "rgba(185,28,28,1)";
      rects.push({ x1: x1 as number, x2: x2 as number, y: y as number, h, color, opacity });
    }

    // 2. Process Active Resting Walls
    const midPrice = cd.length > 0 ? (cd[cd.length - 1] as any).close : null;

    for (const w of activeGroupedRef.current) {
      if (!w.price || w.filled) continue;
      const y = series.priceToCoordinate(w.price);
      if (y == null || !isFinite(y as number)) continue;
      
      const mv = w.max_value_usd ?? 0;
      if (mv < 50_000) continue; // Skip tiny noise walls

      // Approximate start Unix based on age_min
      const startUnix = (Date.now() / 1000) - (w.age_min * 60);
      let px1 = ts.timeToCoordinate(startUnix as Time) as number | null;
      
      // If we don't naturally see placed time, just anchor to now
      if (px1 == null) px1 = lastX;

      // Anchor strategy: start from max(lastCandleX, placedTimeX) to prevent piercing history
      // We pull it back slightly (e.g. 10px) just so it feels grounded on the current candle
      let anchorX1 = Math.max((lastX - 20), px1);

      const isBid = w.side === "bid";
      const isFar = midPrice ? Math.abs(midPrice - w.price) / midPrice > 0.015 : false;

      // Density calculation
      let h = mv > 5_000_000 ? 4 : mv > 2_000_000 ? 3 : mv > 800_000 ? 2 : 1;
      let opacity = h >= 3 ? 0.9 : h === 2 ? 0.75 : 0.55;
      
      if (isFar) {
         opacity = opacity * 0.5;
         h = Math.max(1, h - 1);
      }

      const color = isBid ? `rgba(21,128,61,${opacity})` : `rgba(185,28,28,${opacity})`;
      const showLabel = mv >= 500_000;
      const labelStr = showLabel ? `${isBid ? "BID" : "ASK"} ${(mv / 1_000_000).toFixed(1)}M` : undefined;

      rects.push({ 
        x1: anchorX1, 
        x2: rightEdgeX, 
        y: y as number, 
        h, 
        color, 
        opacity,
        label: labelStr,
        dashed: isFar
      });
    }

    setHistRects(rects);
    setOverlayGeometry(
      buildTradeOverlayGeometry(
        chart,
        series,
        tradeOverlays,
        symbol ?? data?.symbol ?? "",
        candleTimes,
        Math.max(candleStepSec * 2, 600)
      )
    );
  }, [chartSize.w, tradeOverlays, symbol, data?.symbol, candleTimes, candleStepSec]);

  /* Chart init */
  useEffect(() => {
    if (!chartRef.current || !wrapRef.current) return;
    const w = wrapRef.current.clientWidth;
    const h = Math.max(wrapRef.current.clientHeight, 420);
    const chart = createChart(chartRef.current, {
      layout: { background: { type: ColorType.Solid, color: "#d9d9d9" }, textColor: "#1a1a1a" },
      grid: { vertLines: { color: "#c4c4c4", style: LineStyle.Dotted }, horzLines: { color: "#c4c4c4", style: LineStyle.Dotted } },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { borderColor: "#9ca3af" },
      timeScale: { borderColor: "#9ca3af", timeVisible: true, secondsVisible: false },
      width: w, height: h,
    });
    const candles = chart.addSeries(CandlestickSeries, {
      upColor: "#f0f0f0", downColor: "#0a0a0a",
      borderUpColor: "#0a0a0a", borderDownColor: "#0a0a0a",
      wickUpColor: "#0a0a0a", wickDownColor: "#0a0a0a",
    });
    apiRef.current = chart;
    candleRef.current = candles;
    chart.timeScale().subscribeVisibleTimeRangeChange(() => requestAnimationFrame(computeHistRects));
    const obs = new ResizeObserver(() => {
      if (!wrapRef.current) return;
      const nw = wrapRef.current.clientWidth;
      const nh = Math.max(wrapRef.current.clientHeight, 420);
      chart.applyOptions({ width: nw, height: nh });
      setChartSize({ w: nw, h: nh });
      requestAnimationFrame(computeHistRects);
    });
    obs.observe(wrapRef.current);
    setChartSize({ w, h });
    return () => { obs.disconnect(); chart.remove(); };
  }, [computeHistRects]);

  /* Data update */
  useEffect(() => {
    const chart = apiRef.current;
    const series = candleRef.current;
    if (!chart || !series || !data) return;

    if (data.candles?.length) {
      series.setData(data.candles.map((c) => ({ time: c.unix as Time, open: c.o, high: c.h, low: c.l, close: c.c })));
    }

    // Sync Refs for rect comp
    activeGroupedRef.current = groupWalls(data.dom_walls ?? []);
    wallsRef.current = data.wall_history ?? [];

    if (data.candles?.length) {
      /* ── Percentile thresholds (non-zero buy+sell values only) ──────────
         Sorted descending so index 0 = the largest print in the session.

         p03 = top 3%  → Whale Print  (gold arrow) — rare, ~3-6 per session
         p10 = top 10% → Block Trade  (circle)     — notable, ~8-15 per session
         Everything below p10 is noise and hidden.
      ─────────────────────────────────────────────────────────────────── */
      const buys  = data.candles.map((c) => c.large_buy  ?? 0).filter((v) => v > 0).sort((a, b) => b - a);
      const sells = data.candles.map((c) => c.large_sell ?? 0).filter((v) => v > 0).sort((a, b) => b - a);

      const pctile = (arr: number[], p: number) =>
        arr.length ? (arr[Math.max(0, Math.floor(arr.length * p))] ?? 0) : 0;

      /* Buy-side thresholds */
      const buyP03 = pctile(buys, 0.03);
      const buyP10 = pctile(buys, 0.10);

      /* Sell-side thresholds */
      const sellP03 = pctile(sells, 0.03);
      const sellP10 = pctile(sells, 0.10);

      const markers: SeriesMarker<Time>[] = [];

      data.candles.forEach((c) => {
        const buy  = c.large_buy  ?? 0;
        const sell = c.large_sell ?? 0;

        /* ─── BUY side ─── */
        if (buy >= buyP03 && buyP03 > 0) {
          /* Tier 1 — Whale Print: gold arrow, top 3% */
          markers.push({
            time: c.unix as Time,
            position: "belowBar",
            shape: "arrowUp",
            color: "#d4af5e",
            size: 3,
            text: "",
          });
        } else if (buy >= buyP10 && buyP10 > 0) {
          /* Tier 2 — Block Trade: bright green circle */
          markers.push({
            time: c.unix as Time,
            position: "belowBar",
            shape: "circle",
            color: "#22c55e",
            size: 2,
            text: "",
          });
        }

        /* ─── SELL side ─── */
        if (sell >= sellP03 && sellP03 > 0) {
          /* Tier 1 — Whale Print: gold arrow, top 3% */
          markers.push({
            time: c.unix as Time,
            position: "aboveBar",
            shape: "arrowDown",
            color: "#d4af5e",
            size: 3,
            text: "",
          });
        } else if (sell >= sellP10 && sellP10 > 0) {
          /* Tier 2 — Block Trade: bright red circle */
          markers.push({
            time: c.unix as Time,
            position: "aboveBar",
            shape: "circle",
            color: "#f87171",
            size: 2,
            text: "",
          });
        }
      });

      markers.sort((a, b) => (a.time as number) - (b.time as number));
      createSeriesMarkers(series, markers);
    }

    chart.timeScale().fitContent();
    requestAnimationFrame(() => requestAnimationFrame(computeHistRects));
  }, [data, computeHistRects]);

  if (loading && !data) return <div className="funda-chart-loading">Loading whale orderflow…</div>;

  return (
    <div className="whale-chart-layout dash-panel-terminal" style={{ background: "transparent", border: "none" }}>
      {/* ── Clean Bid/Ask liquidity header ─────────────────────── */}
      {data?.summary && (
        <LiquidityBar
          symbol={data.symbol}
          candleCount={data.candles.length}
          bidUsd={data.summary.ob_bid_usd}
          askUsd={data.summary.ob_ask_usd}
          pressure={data.summary.ob_pressure}
          spoofLevels={data.summary.ob_spoof_levels}
        />
      )}

      {/* ── Main chart row ──────────────────────────────────────── */}
      <div className="whale-main-row">
        <div ref={wrapRef} style={{ position: "relative", flex: 1, minWidth: 0, minHeight: 420, background: "#d9d9d9", borderRadius: "12px", border: "1px solid #b0b0b0", overflow: "hidden" }}>
          <div ref={chartRef} style={{ position: "absolute", inset: 0 }} />
          <HistoricalWallOverlay rects={histRects} width={chartSize.w} height={chartSize.h} />
          <HeroOverlayLayer
            width={chartSize.w}
            height={chartSize.h}
            overlays={overlayGeometry}
            showLabels={false}
          />
        </div>
        {data && <DomPanel walls={data.dom_walls} summary={data.summary} />}
      </div>

      {/* ── Multi-TF CVD below chart ──────────────────────────────── */}
      {data && (
        <MultiTfCvdPanel tfPressure={data.tf_pressure} />
      )}

    </div>
  );
}
