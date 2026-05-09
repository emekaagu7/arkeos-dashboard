/**
 * LiquidationHeatmapChart — Coinglass Liquidation Heatmap replication
 *
 * Architecture:
 *  - lightweight-charts v5 for candles + price axis (pixel-perfect)
 *  - createPriceLine() per cluster level — stays at correct price through pan/zoom
 *  - Canvas overlay for coloured gradient bands behind the price lines
 *  - Recharts AreaChart for OI + OI-delta histogram below
 *  - Forced liquidation ticker at the bottom
 *
 * Data limitation note (important):
 *  Coinglass shows ~30–50 horizontal bands spanning ±8% from price because they
 *  estimate liquidation levels using OI distribution models across 100+ leverage bands.
 *  Our system stores the actual confirmed liquidation clusters (top-3 + bottom-3 magnets).
 *  We have 6 real levels vs their ~50 estimated levels. The lines will be fewer but more
 *  accurate — they represent actual confirmed cluster positions, not estimates.
 *
 *  To get more lines: add all 6 magnet columns to your 5m CSV writer (see roadmap).
 */
import { useEffect, useRef, useCallback, useMemo, useState } from "react";
import {
  createChart,
  CandlestickSeries,
  ColorType,
  LineStyle,
  CrosshairMode,
} from "lightweight-charts";
import type { IChartApi, ISeriesApi, Time, LineWidth } from "lightweight-charts";
import type { HeatmapData, HeatmapCluster } from "../../hooks/useFundamentals";
import type { PortfolioTrade } from "../../types/portfolio";
import { HeroOverlayLayer } from "../HeroOverlayLayer";

/* ═══════════════════════════════════════════════════════════════════
   COLOR SCALE  — Coinglass purple→cyan→lime→yellow
   ═══════════════════════════════════════════════════════════════════ */
type Rgb = [number, number, number];

const COLOR_STOPS: Array<{ threshold: number; rgb: Rgb }> = [
  { threshold: 0, rgb: [60, 0, 140] },  // dark purple
  { threshold: 10, rgb: [90, 0, 180] },  // medium purple
  { threshold: 25, rgb: [130, 0, 220] },  // bright purple
  { threshold: 50, rgb: [0, 150, 210] },  // cyan
  { threshold: 80, rgb: [0, 210, 185] },  // aqua-green
  { threshold: 130, rgb: [60, 220, 70] }, // lime
  { threshold: 200, rgb: [200, 240, 30] }, // yellow-green
  { threshold: 300, rgb: [255, 235, 0] }, // bright yellow
];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * Math.min(1, Math.max(0, t));
}

function heatRgb(notionalUsd: number): Rgb {
  const M = notionalUsd / 1_000_000;
  for (let i = COLOR_STOPS.length - 1; i >= 0; i--) {
    if (M >= COLOR_STOPS[i].threshold) {
      const next = COLOR_STOPS[i + 1];
      if (!next) return COLOR_STOPS[i].rgb;
      const t = (M - COLOR_STOPS[i].threshold) / (next.threshold - COLOR_STOPS[i].threshold);
      return [
        Math.round(lerp(COLOR_STOPS[i].rgb[0], next.rgb[0], t)),
        Math.round(lerp(COLOR_STOPS[i].rgb[1], next.rgb[1], t)),
        Math.round(lerp(COLOR_STOPS[i].rgb[2], next.rgb[2], t)),
      ];
    }
  }
  return COLOR_STOPS[0].rgb;
}



function lineW(notionalUsd: number): LineWidth {
  const M = notionalUsd / 1_000_000;
  if (M < 25) return 1;
  if (M < 80) return 2;
  if (M < 200) return 3;
  return 4;
}

function bandH(notionalUsd: number): number {
  const M = notionalUsd / 1_000_000;
  if (M < 10) return 4;
  if (M < 40) return 6;
  if (M < 100) return 9;
  if (M < 250) return 13;
  return 18;
}

/* ═══════════════════════════════════════════════════════════════════
   FORMAT HELPERS
   ═══════════════════════════════════════════════════════════════════ */
function fmtUsd(v: number | null | undefined): string {
  if (v == null) return "—";
  const a = Math.abs(v);
  if (a >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `$${(v / 1e6).toFixed(1)}M`;
  if (a >= 1e3) return `$${(v / 1e3).toFixed(0)}K`;
  return `$${v.toFixed(0)}`;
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

function buildTradeOverlayGeometry(
  chart: IChartApi,
  candleSeries: ISeriesApi<"Candlestick">,
  trades: PortfolioTrade[],
  symbol: string,
  candleTimes: number[],
  maxDistanceSec: number
): OverlayGeometry[] {
  const timeScale = chart.timeScale();
  const normalized = symbol.toUpperCase();
  const out: OverlayGeometry[] = [];

  for (const t of trades) {
    if ((t.symbol ?? "").toUpperCase() !== normalized) continue;
    if (t.entry_price == null || !Number.isFinite(t.entry_price)) continue;
    const rawEntry = toUnixSeconds(t.entry_time);
    const entryTime = rawEntry != null ? snapToNearestCandleTime(rawEntry, candleTimes, maxDistanceSec) : null;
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

    out.push({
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

  return out.slice(-50);
}


/* ═══════════════════════════════════════════════════════════════════
   CANVAS BAND DRAWING
   ═══════════════════════════════════════════════════════════════════ */
function drawBands(
  canvas: HTMLCanvasElement,
  series: ISeriesApi<"Candlestick">,
  clusters: HeatmapCluster[]
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const W = canvas.width;

  for (const cl of clusters) {
    const y = series.priceToCoordinate(cl.price);
    if (y == null || !isFinite(y as number)) continue;

    const yPx = y as number;
    const h = bandH(cl.notional_usd);
    const [r, g, b] = heatRgb(cl.notional_usd);

    // Coinglass: solid on left, fades to transparent on right
    const grad = ctx.createLinearGradient(0, 0, W, 0);
    const baseAlpha = 0.15 + Math.min(0.28, (cl.notional_usd / 3e8));
    grad.addColorStop(0, `rgba(${r},${g},${b},${baseAlpha})`);
    grad.addColorStop(0.55, `rgba(${r},${g},${b},${baseAlpha * 0.8})`);
    grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, yPx - h / 2, W, h);
  }
}


/* ═══════════════════════════════════════════════════════════════════
   MAIN COMPONENT
   ═══════════════════════════════════════════════════════════════════ */
type Props = {
  data: HeatmapData | null;
  loading: boolean;
  trades?: PortfolioTrade[];
  symbol?: string;
};

export function LiquidationHeatmapChart({ data, loading, trades = [], symbol = "" }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const chartDivRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const apiRef = useRef<IChartApi | null>(null);
  const candleRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const clustersRef = useRef<HeatmapCluster[]>([]);
  const priceLinesRef = useRef<any[]>([]); // Track active price lines for cleanup
  const rafRef = useRef<number>(0);
  const [chartSize, setChartSize] = useState({ w: 0, h: 460 });
  const [overlayGeometry, setOverlayGeometry] = useState<OverlayGeometry[]>([]);
  const symbolForTrades = symbol || data?.symbol || "";
  const candleTimes = useMemo(() => (data?.candles ?? []).map((c) => c.unix), [data?.candles]);
  const candleStepSec = useMemo(() => {
    if (candleTimes.length < 2) return 300;
    let minStep = Infinity;
    for (let i = 1; i < candleTimes.length; i++) {
      const d = candleTimes[i] - candleTimes[i - 1];
      if (d > 0 && d < minStep) minStep = d;
    }
    return Number.isFinite(minStep) ? minStep : 300;
  }, [candleTimes]);
  const tradeOverlays = useMemo(
    () => trades.filter((t) => (t.symbol ?? "").toUpperCase() === symbolForTrades.toUpperCase()),
    [trades, symbolForTrades]
  );

  /* ── Canvas redraw ─────────────────────────────────────────────── */
  const scheduleRedraw = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      const canvas = canvasRef.current;
      const chart = apiRef.current;
      const series = candleRef.current;
      if (canvas && series && clustersRef.current.length) {
        drawBands(canvas, series, clustersRef.current);
      }
      if (chart && series) {
        setOverlayGeometry(
          buildTradeOverlayGeometry(
            chart,
            series,
            tradeOverlays,
            symbolForTrades,
            candleTimes,
            Math.max(candleStepSec * 2, 600)
          )
        );
      }
    });
  }, [tradeOverlays, symbolForTrades, candleTimes, candleStepSec]);

  /* ── Chart init ────────────────────────────────────────────────── */
  useEffect(() => {
    if (!chartDivRef.current || !wrapRef.current) return;

    const chart = createChart(chartDivRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: "#111111" },
        textColor: "#6b7280",
      },
      grid: {
        vertLines: { color: "rgba(255,255,255,0.04)", style: LineStyle.Dotted },
        horzLines: { color: "rgba(255,255,255,0.04)", style: LineStyle.Dotted },
      },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: {
        borderColor: "rgba(255,255,255,0.08)",
        textColor: "rgba(250,250,247,0.45)",
        scaleMargins: { top: 0.04, bottom: 0.04 },
      },
      timeScale: {
        borderColor: "rgba(255,255,255,0.08)",
        timeVisible: true,
        secondsVisible: false,
      },
      width: wrapRef.current.clientWidth,
      height: Math.max(wrapRef.current.clientHeight, 480),
    });
    setChartSize({
      w: wrapRef.current.clientWidth,
      h: Math.max(wrapRef.current.clientHeight, 480),
    });

    const candles = chart.addSeries(CandlestickSeries, {
      upColor: "#f5f2e8",
      downColor: "#111111",
      borderUpColor: "#888880",
      borderDownColor: "#555555",
      wickUpColor: "#888880",
      wickDownColor: "#666666",
    });

    apiRef.current = chart;
    candleRef.current = candles;

    chart.timeScale().subscribeVisibleTimeRangeChange(scheduleRedraw);

    const obs = new ResizeObserver(() => {
      if (!wrapRef.current) return;
      const nw = wrapRef.current.clientWidth;
      const nh = Math.max(wrapRef.current.clientHeight, 480);
      chart.applyOptions({ width: nw, height: nh });
      setChartSize({ w: nw, h: nh });
      if (canvasRef.current) {
        canvasRef.current.width = nw;
        canvasRef.current.height = nh;
      }
      scheduleRedraw();
    });
    obs.observe(wrapRef.current);

    return () => {
      obs.disconnect();
      chart.remove();
      cancelAnimationFrame(rafRef.current);
    };
  }, [scheduleRedraw]);

  /* ── Data update ───────────────────────────────────────────────── */
  useEffect(() => {
    const chart = apiRef.current;
    const series = candleRef.current;
    if (!chart || !series || !data) return;

    // Set candles
      if (data.candles?.length) {
      series.setData(
        data.candles.map((c) => ({
          time: c.unix as Time,
          open: c.o, high: c.h, low: c.l, close: c.c,
        }))
      );
      chart.timeScale().fitContent();
      setOverlayGeometry(
        buildTradeOverlayGeometry(
          chart,
          series,
          tradeOverlays,
          symbolForTrades,
          candleTimes,
          Math.max(candleStepSec * 2, 600)
        )
      );
    }

    // Store clusters for canvas drawing
    clustersRef.current = data.clusters ?? [];

    // Cleanup old price lines before creating new ones
    priceLinesRef.current.forEach(line => {
      try { series.removePriceLine(line); } catch (e) { /* ignore */ }
    });
    priceLinesRef.current = [];

    // Draw price lines at each cluster level (stays fixed through pan/zoom)
    for (const cl of data.clusters ?? []) {
      const [r, g, b] = heatRgb(cl.notional_usd);
      const M = cl.notional_usd / 1_000_000;
      const isLong = cl.type === "LONG";

      const line = series.createPriceLine({
        price: cl.price,
        color: `rgba(${r},${g},${b},0.92)`,
        lineWidth: lineW(cl.notional_usd),
        lineStyle: LineStyle.Solid,
        axisLabelVisible: true,
        axisLabelColor: `rgba(${r},${g},${b},0.85)`,
        // Title shows direction + notional
        title: `${isLong ? "▼LIQ" : "▲LIQ"} ${M.toFixed(0)}M`,
      });
      priceLinesRef.current.push(line);
    }

    // Sync canvas size
    if (canvasRef.current && wrapRef.current) {
      canvasRef.current.width = wrapRef.current.clientWidth;
      canvasRef.current.height = wrapRef.current.clientHeight || 480;
    }

    // Two-frame delay so chart finishes layout before we sample priceToCoordinate
    requestAnimationFrame(() => requestAnimationFrame(scheduleRedraw));
  }, [data, scheduleRedraw, tradeOverlays, symbolForTrades, candleTimes, candleStepSec]);


  const d = data;

  return (
    <div className="funda-chart-wrap dash-panel-terminal" style={{ background: "transparent", border: "none" }}>

      {/* ── Chart sub-header — chart-specific context only ──────────── */}
      <div style={{
        display:        "flex",
        alignItems:     "center",
        justifyContent: "space-between",
        flexShrink:     0,
        padding:        "12px 20px",
        borderBottom:   "1px solid rgba(255,255,255,0.06)",
        gap:            20,
        flexWrap:       "wrap",
      }}>
        <div>
          <div className="dash-hero-head-title">Liquidation Heatmap · Institutional Levels</div>
          <div className="dash-hero-head-sub">
            {d ? `${d.symbol} · 5m · ${d.candles?.length ?? 0} visible bars` : "Loading…"}
          </div>
        </div>

        {d && (
          <div style={{ display: "flex", gap: 20, alignItems: "center" }}>
            <HmStat label="IN-PLAY" value={String(d.in_play_count ?? "—")} color="#60a5fa" />
            <div style={{ width: 1, height: 24, background: "rgba(255,255,255,0.08)" }} />
            <HmStat
              label="NET PULL"
              value={fmtUsd(d.net_pull)}
              color={(d.net_pull ?? 0) >= 0 ? "#4ade80" : "#f87171"}
            />
            {d.nearest_top && (
              <>
                <div style={{ width: 1, height: 24, background: "rgba(255,255,255,0.08)" }} />
                <HmStat
                  label="NEAREST SHORT"
                  value={`+${d.nearest_top.distance_pct?.toFixed(2)}%`}
                  color="#f87171"
                />
              </>
            )}
            {d.nearest_bottom && (
              <HmStat
                label="NEAREST LONG"
                value={`-${d.nearest_bottom.distance_pct?.toFixed(2)}%`}
                color="#4ade80"
              />
            )}
          </div>
        )}
      </div>

      {/* ── Colour-scale legend ───────────────────────────────────── */}
      <div className="heatmap-legend">
        <span style={{ fontSize: 9, color: "rgba(250,250,247,0.28)", letterSpacing: "0.12em" }}>
          INTENSITY →
        </span>
        {([
          ["rgba(100,0,200,0.9)", "<$25M"],
          ["rgba(0,160,210,0.9)", "$25–80M"],
          ["rgba(60,220,70,0.9)", "$80–200M"],
          ["rgba(255,235,0,0.95)", ">$200M"],
        ] as [string, string][]).map(([col, label]) => (
          <span key={label} className="heatmap-legend-item">
            <span style={{ background: col, width: 28, height: 4, display: "inline-block", borderRadius: 2 }} />
            <span style={{ fontSize: 9, color: "rgba(250,250,247,0.45)" }}>{label}</span>
          </span>
        ))}
        <span style={{ marginLeft: "auto", fontSize: 9, color: "rgba(250,250,247,0.28)" }}>
          ▲ SHORT · ▼ LONG
        </span>
      </div>

      {/* ── Loading ───────────────────────────────────────────────── */}
      {loading && !d && (
        <div className="funda-chart-loading">Loading liquidation heatmap…</div>
      )}

      {/* ── Main chart: canvas behind + lwcharts on top ──────────── */}
      <div ref={wrapRef} style={{ position: "relative", flex: 1, minHeight: 460 }}>
        <canvas
          ref={canvasRef}
          style={{ position: "absolute", inset: 0, pointerEvents: "none", zIndex: 0 }}
        />
        <div
          ref={chartDivRef}
          style={{ position: "absolute", inset: 0, zIndex: 1 }}
        />
        <HeroOverlayLayer
          width={chartSize.w}
          height={chartSize.h}
          overlays={overlayGeometry}
          showLabels={false}
        />
      </div>

      {/* ── Dual Tables (Liquidation Levels & Real-Time) ──────────── */}
      <div style={{ display: "flex", gap: 16, marginTop: 16, alignItems: "stretch" }}>

        {/* Box 1: Liquidation Levels */}
        <div style={{ flex: "1 1 0", minWidth: 0, padding: "14px 16px 10px", background: "#171717", border: "1px solid rgba(255,255,255,0.06)", borderRadius: 10 }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: "rgba(250,250,247,0.45)", marginBottom: 10, letterSpacing: "0.1em" }}>
            LIQUIDATION LEVELS
          </div>
          {d?.clusters?.length ? (
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11, fontFamily: "var(--dash-font-mono, monospace)" }}>
              <thead>
                <tr style={{ color: "rgba(250,250,247,0.28)", fontSize: 9, letterSpacing: "0.08em" }}>
                  {["PRICE", "NOTIONAL", "TYPE", "DIST"].map(h => (
                    <td key={h} style={{ paddingBottom: 6, paddingRight: 8 }}>{h}</td>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[...d.clusters]
                  .sort((a, b) => b.notional_usd - a.notional_usd)
                  .slice(0, 10)
                  .map((cl, i) => {
                    const dist = d.current_price ? ((cl.price - d.current_price) / d.current_price * 100) : null;
                    const [r, g, b_] = heatRgb(cl.notional_usd);
                    return (
                      <tr key={i} style={{ borderTop: "1px solid rgba(255,255,255,0.04)" }}>
                        <td style={{ padding: "5px 8px 5px 0", color: cl.type === "LONG" ? "#4ade80" : "#f87171", fontWeight: 700 }}>
                          <span style={{ color: `rgb(${r},${g},${b_})`, marginRight: 4 }}>●</span>
                          ${cl.price.toFixed(2)}
                        </td>
                        <td style={{ padding: "5px 8px 5px 0", color: "rgba(250,250,247,0.80)" }}>{fmtUsd(cl.notional_usd)}</td>
                        <td style={{ padding: "5px 8px 5px 0", color: cl.type === "LONG" ? "#4ade80" : "#f87171" }}>
                          {cl.type === "LONG" ? "▼ LONG" : "▲ SHORT"}
                        </td>
                        <td style={{ padding: "5px 0 5px 0", color: "rgba(250,250,247,0.40)" }}>
                          {dist != null ? `${dist >= 0 ? "+" : ""}${dist.toFixed(2)}%` : "—"}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          ) : (
            <div style={{ color: "rgba(250,250,247,0.28)", fontSize: 12, textAlign: "center", padding: "20px 0" }}>No cluster data</div>
          )}
        </div>

        {/* Box 2: Real-Time Liquidations */}
        <div style={{ flex: "1 1 0", minWidth: 0, padding: "14px 16px 10px", background: "#171717", border: "1px solid rgba(255,255,255,0.06)", borderRadius: 10 }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: "rgba(250,250,247,0.45)", marginBottom: 10, letterSpacing: "0.1em", display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#f87171", display: "inline-block" }} />
            REAL-TIME LIQUIDATIONS
          </div>
          {d?.liquidations?.length ? (
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11, fontFamily: "var(--dash-font-mono, monospace)" }}>
              <thead>
                <tr style={{ color: "rgba(250,250,247,0.28)", fontSize: 9, letterSpacing: "0.08em" }}>
                  {["TYPE", "VALUE", "TIME"].map(h => (
                    <td key={h} style={{ paddingBottom: 6, paddingRight: 8 }}>{h}</td>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[...d.liquidations].reverse().slice(0, 10).map((liq, i) => {
                  const isLong = liq.long_usd > liq.short_usd;
                  const val = Math.max(liq.long_usd, liq.short_usd);
                  const ts = new Date(liq.unix * 1000).toISOString().slice(11, 19);
                  const color = isLong ? "#f87171" : "#4ade80";
                  return (
                    <tr key={i} style={{ borderTop: "1px solid rgba(255,255,255,0.04)", background: isLong ? "rgba(248,113,113,0.04)" : "rgba(74,222,128,0.04)" }}>
                      <td style={{ padding: "5px 8px 5px 0", color, fontWeight: 700 }}>
                        {isLong ? "LONG LIQ" : "SHORT LIQ"}
                      </td>
                      <td style={{ padding: "5px 8px 5px 0", color: "rgba(250,250,247,0.80)" }}>
                        ${(val / 1000).toFixed(2)}K
                      </td>
                      <td style={{ padding: "5px 0 5px 0", color: "rgba(250,250,247,0.40)" }}>{ts}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <div style={{ color: "rgba(250,250,247,0.28)", fontSize: 12, textAlign: "center", padding: "20px 0" }}>No liquidation data</div>
          )}
        </div>
      </div>

    </div>
  );
}

/* ── Stat widget ─────────────────────────────────────────────────── */
function HmStat({
  label,
  value,
  color = "rgba(250,250,247,0.85)",
}: {
  label: string;
  value: string;
  color?: string;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 3 }}>
      <span style={{ color: "rgba(250,250,247,0.38)", fontSize: 9, fontWeight: 700, letterSpacing: "0.1em" }}>{label}</span>
      <span style={{ color, fontSize: 13, fontWeight: 700, fontFamily: "var(--dash-font-mono, monospace)" }}>{value}</span>
    </div>
  );
}
