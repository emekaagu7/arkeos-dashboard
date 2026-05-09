/**
 * CvdFlowPage — Institutional vs Retail CVD Divergence
 *
 * Layout (top → bottom):
 *   ① Stats strip — regime, Z-spread, raw last-bar context
 *   ② Price chart (lightweight-charts, cream/black candles) — the "why"
 *   ③ Cumulative Z-score chart — slightly shorter than price; crosshair synced by bar index
 *
 * Why cumulative Z instead of per-bar Z:
 *   Per-bar Z oscillates around 0 — hard to read trend.
 *   Cumulative Z drifts directionally when institutions consistently lean
 *   one way: rising gold + falling grey = accumulation into weakness.
 */
import { useEffect, useRef, useMemo, useState } from "react";
import {
  createChart,
  CandlestickSeries,
  ColorType,
  LineStyle,
  CrosshairMode,
} from "lightweight-charts";
import type { IChartApi, ISeriesApi, Time } from "lightweight-charts";
import {
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Area,
} from "recharts";
import type { Acceleration, MomentumStack, OFCandle, Trajectory } from "../../hooks/useFundamentals";

/* ═══════════════════════════════════════════════════════════════════
   MATH
   ═══════════════════════════════════════════════════════════════════ */
function mean(a: number[]): number {
  if (!a.length) return 0;
  return a.reduce((s, x) => s + x, 0) / a.length;
}

function stdSample(a: number[]): number {
  if (a.length < 2) return 1e-12;
  const m = mean(a);
  return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)) || 1e-12;
}

/** Rolling Z-score (each point vs trailing window, capped at ±4σ for readability) */
function rollingZ(values: number[], window: number): number[] {
  const n = values.length;
  const out = new Array<number>(n).fill(0);
  const w = Math.max(5, window);
  for (let i = 0; i < n; i++) {
    const lo = Math.max(0, i - w + 1);
    const slice = values.slice(lo, i + 1);
    const m = mean(slice);
    const s = stdSample(slice);
    out[i] = Math.max(-4, Math.min(4, (values[i] - m) / s));
  }
  return out;
}

/** Cumulative sum */
function cumsum(arr: number[]): number[] {
  const out = new Array<number>(arr.length).fill(0);
  let acc = 0;
  for (let i = 0; i < arr.length; i++) {
    acc += arr[i];
    out[i] = acc;
  }
  return out;
}

/* ═══════════════════════════════════════════════════════════════════
   HELPERS
   ═══════════════════════════════════════════════════════════════════ */
function fmtTs(unix: number): string {
  return new Date(unix * 1000).toISOString().slice(11, 16);
}
function fmtUsdK(v: number): string {
  const a = Math.abs(v);
  const sign = v < 0 ? "-" : "+";
  if (a >= 1e6) return `${sign}$${(a / 1e6).toFixed(2)}M`;
  if (a >= 1e3) return `${sign}$${(a / 1e3).toFixed(0)}K`;
  return `${sign}$${a.toFixed(0)}`;
}

/** CVD divergence (Recharts); price chart is slightly taller for readability */
const CVD_LINE_CHART_H  = 300;
const CVD_PRICE_CHART_H = CVD_LINE_CHART_H + 44;

function nearestIndexByUnix(candles: OFCandle[], unix: number): number {
  if (!candles.length) return 0;
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < candles.length; i++) {
    const d = Math.abs(candles[i].unix - unix);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

function crosshairTimeToUnix(t: Time | undefined): number | null {
  if (t === undefined || t === null) return null;
  if (typeof t === "number" && Number.isFinite(t)) return t;
  return null;
}

/** Recharts 3: activeTooltipIndex may be number or numeric string */
function parseActiveBarIndex(raw: unknown): number | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw === "number" && Number.isFinite(raw) && raw >= 0) return Math.floor(raw);
  if (typeof raw === "string") {
    const n = Number(raw);
    if (Number.isFinite(n) && n >= 0) return Math.floor(n);
  }
  return null;
}

/* ═══════════════════════════════════════════════════════════════════
   TYPES
   ═══════════════════════════════════════════════════════════════════ */
type Props = {
  candles:      OFCandle[];
  momentum:     MomentumStack | null;
  trajectory:   Trajectory | null;   // reserved for future overlay
  acceleration: Acceleration | null; // reserved for future overlay
  loading:      boolean;
};

type ChartPoint = {
  ts:         string;
  unix:       number;
  cumLarge:   number;
  cumRetail:  number;
  spread:     number;
  rawLarge:   number;
  rawRetail:  number;
};

/* ═══════════════════════════════════════════════════════════════════
   CUSTOM TOOLTIP
   ═══════════════════════════════════════════════════════════════════ */
function CvdTooltip({ active, payload, label }: {
  active?:   boolean;
  payload?:  Array<{ dataKey?: string; name?: string; value?: number; color?: string; payload?: ChartPoint }>;
  label?:    string;
}) {
  if (!active || !payload?.length) return null;
  const raw = payload[0]?.payload;
  return (
    <div style={{
      background: "#111",
      border:     "1px solid rgba(255,255,255,0.12)",
      borderRadius: 7,
      padding:    "10px 14px",
      fontSize:   10,
      fontFamily: "monospace",
      minWidth:   200,
    }}>
      <div style={{ color: "rgba(250,250,247,0.42)", marginBottom: 8, fontFamily: "sans-serif", fontSize: 9, letterSpacing: "0.08em" }}>
        {label}
      </div>
      {payload.map((p, i) => {
        const v = p.value ?? 0;
        const nm = String(p.name ?? "");
        const isSpread = nm.toLowerCase().includes("spread");
        return (
          <div key={i} style={{ display: "flex", justifyContent: "space-between", gap: 20, color: p.color, marginBottom: 3 }}>
            <span style={{ color: "rgba(250,250,247,0.55)", fontFamily: "sans-serif" }}>{nm}</span>
            <span style={{ fontWeight: 700 }}>
              {v > 0 ? "+" : ""}{v.toFixed(2)}{isSpread ? "σ" : ""}
            </span>
          </div>
        );
      })}
      {raw != null && (raw.rawLarge !== 0 || raw.rawRetail !== 0) && (
        <div style={{ marginTop: 8, paddingTop: 8, borderTop: "1px solid rgba(255,255,255,0.07)", color: "rgba(250,250,247,0.38)", fontSize: 9, fontFamily: "sans-serif" }}>
          Raw: large {fmtUsdK(raw.rawLarge)} · retail {fmtUsdK(raw.rawRetail)}
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════
   PRICE CHART (lightweight-charts) — crosshair synced with CVD Recharts by index
   ═══════════════════════════════════════════════════════════════════ */
type PriceChartProps = {
  candles:             OFCandle[];
  syncIndex:           number | null;
  onSyncIndexChange:   (index: number | null) => void;
};

function PriceChart({ candles, syncIndex, onSyncIndexChange }: PriceChartProps) {
  const wrapRef   = useRef<HTMLDivElement>(null);
  const chartRef  = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const candlesRef = useRef(candles);
  candlesRef.current = candles;
  const onIdxRef = useRef(onSyncIndexChange);
  onIdxRef.current = onSyncIndexChange;

  useEffect(() => {
    if (!wrapRef.current) return;
    const h = wrapRef.current.clientHeight || CVD_PRICE_CHART_H;
    const chart = createChart(wrapRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: "#111111" },
        textColor:  "rgba(250,250,247,0.45)",
      },
      grid: {
        vertLines: { color: "rgba(255,255,255,0.04)", style: LineStyle.Dotted },
        horzLines: { color: "rgba(255,255,255,0.04)", style: LineStyle.Dotted },
      },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: {
        borderColor: "rgba(255,255,255,0.08)",
        textColor:   "rgba(250,250,247,0.45)",
        scaleMargins: { top: 0.06, bottom: 0.06 },
      },
      timeScale: {
        borderColor:     "rgba(255,255,255,0.08)",
        timeVisible:     true,
        secondsVisible:  false,
      },
      width:  wrapRef.current.clientWidth,
      height: h,
    });

    const series = chart.addSeries(CandlestickSeries, {
      upColor:       "#f5f2e8",
      downColor:     "#111111",
      borderUpColor: "#888880",
      borderDownColor: "#555555",
      wickUpColor:   "#888880",
      wickDownColor: "#666666",
    });

    chartRef.current  = chart;
    seriesRef.current = series;

    const onCross = (param: { point?: { x: number; y: number }; time?: Time }) => {
      if (!param.point || param.point.x < 0) {
        onIdxRef.current(null);
        return;
      }
      const tu = crosshairTimeToUnix(param.time);
      if (tu == null) {
        onIdxRef.current(null);
        return;
      }
      onIdxRef.current(nearestIndexByUnix(candlesRef.current, tu));
    };
    chart.subscribeCrosshairMove(onCross);

    const obs = new ResizeObserver(() => {
      if (!wrapRef.current) return;
      chart.applyOptions({
        width:  wrapRef.current.clientWidth,
        height: wrapRef.current.clientHeight || CVD_PRICE_CHART_H,
      });
    });
    obs.observe(wrapRef.current);
    return () => {
      chart.unsubscribeCrosshairMove(onCross);
      obs.disconnect();
      chart.remove();
      chartRef.current = null;
      seriesRef.current = null;
    };
  }, []);

  useEffect(() => {
    const series = seriesRef.current;
    const chart  = chartRef.current;
    if (!series || !chart || !candles.length) return;
    series.setData(
      candles.map((c) => ({
        time:  c.unix as Time,
        open:  c.o,
        high:  c.h,
        low:   c.l,
        close: c.c,
      }))
    );
    chart.timeScale().fitContent();
  }, [candles]);

  /* Drive lw crosshair from CVD chart hover (setCrosshair does not re-fire subscribe) */
  useEffect(() => {
    const chart  = chartRef.current;
    const series = seriesRef.current;
    const cd     = candlesRef.current;
    if (!chart || !series || !cd.length) return;
    if (syncIndex == null || syncIndex < 0 || syncIndex >= cd.length) {
      chart.clearCrosshairPosition();
      return;
    }
    const c = cd[syncIndex];
    chart.setCrosshairPosition(c.c, c.unix as Time, series);
  }, [syncIndex, candles]);

  return <div ref={wrapRef} style={{ width: "100%", height: "100%" }} />;
}

/* ═══════════════════════════════════════════════════════════════════
   REGIME STRIP
   ═══════════════════════════════════════════════════════════════════ */
function RegimeStrip({ regime, regimeColor, lastSpreadZ, window: win, lastLarge, lastRetail, momentum }: {
  regime:       string;
  regimeColor:  string;
  lastSpreadZ:  number;
  window:       number;
  lastLarge:    number;
  lastRetail:   number;
  momentum:     MomentumStack | null;
}) {
  const meterPos = Math.max(-1, Math.min(1, lastSpreadZ / 3));
  const pct      = (meterPos + 1) / 2 * 100;

  return (
    <div style={{
      display:      "flex",
      flexWrap:     "wrap",
      alignItems:   "center",
      gap:          20,
      padding:      "12px 20px",
      background:   "rgba(8,8,8,0.92)",
      border:       "1px solid rgba(255,255,255,0.07)",
      borderRadius: 10,
    }}>
      {/* Regime label */}
      <div style={{ flex: "1 1 240px" }}>
        <div style={{ fontSize: 9, color: "rgba(250,250,247,0.42)", letterSpacing: "0.1em", marginBottom: 4 }}>DIVERGENCE READ</div>
        <div style={{ fontSize: 13, fontWeight: 700, color: regimeColor, letterSpacing: "0.02em" }}>{regime}</div>
        <div style={{ fontSize: 9, color: "rgba(250,250,247,0.38)", marginTop: 3 }}>
          Σ Z-spread: {lastSpreadZ >= 0 ? "+" : ""}{lastSpreadZ.toFixed(2)} · {win}-bar window
        </div>
      </div>

      {/* Raw last bar */}
      <div style={{ flex: "1 1 180px" }}>
        <div style={{ fontSize: 9, color: "rgba(250,250,247,0.42)", letterSpacing: "0.1em", marginBottom: 4 }}>LAST BAR (raw USD)</div>
        <div style={{ fontFamily: "monospace", fontSize: 11 }}>
          <span style={{ color: "#d4af5e" }}>Large {fmtUsdK(lastLarge)}</span>
          <span style={{ color: "rgba(250,250,247,0.30)", margin: "0 6px" }}>·</span>
          <span style={{ color: "rgba(250,250,247,0.55)" }}>Retail {fmtUsdK(lastRetail)}</span>
        </div>
      </div>

      {/* Meter */}
      <div style={{ flex: "1 1 200px" }}>
        <div style={{ fontSize: 9, color: "rgba(250,250,247,0.42)", letterSpacing: "0.1em", marginBottom: 6 }}>INST. LEAN</div>
        <div style={{ position: "relative", height: 8, borderRadius: 4, background: "linear-gradient(90deg, rgba(248,113,113,0.4), rgba(255,255,255,0.08) 50%, rgba(74,222,128,0.4))" }}>
          <div style={{
            position:   "absolute",
            top:        -3,
            width:      3,
            height:     14,
            background: "#fafaf7",
            borderRadius: 2,
            left:       `calc(${pct}% - 1.5px)`,
            boxShadow:  "0 0 8px rgba(212,175,94,0.55)",
          }} />
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 8, color: "rgba(250,250,247,0.28)", marginTop: 4 }}>
          <span>Retail</span><span>Neutral</span><span>Large</span>
        </div>
      </div>

      {/* Momentum verdict */}
      {momentum?.verdict && (
        <div style={{ flex: "0 0 auto" }}>
          <div style={{ fontSize: 9, color: "rgba(250,250,247,0.42)", letterSpacing: "0.1em", marginBottom: 4 }}>FLOW VERDICT</div>
          <div style={{ fontSize: 11, fontWeight: 700, color:
            momentum.verdict.includes("BULL") ? "#4ade80" :
            momentum.verdict.includes("BEAR") ? "#f87171" : "rgba(250,250,247,0.55)",
          }}>
            {momentum.verdict.replace(/_/g, " ")}
            {momentum.pos_tf_count != null && (
              <span style={{ color: "rgba(250,250,247,0.35)", fontWeight: 400, marginLeft: 6, fontSize: 9 }}>
                {momentum.pos_tf_count}/5 TF
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════
   MAIN PAGE
   ═══════════════════════════════════════════════════════════════════ */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function CvdFlowPage({ candles, momentum, trajectory: _trajectory, acceleration: _acceleration, loading }: Props) {
  const [mode, setMode] = useState<"cumulative" | "perbar">("cumulative");

  const hasSplit = useMemo(
    () => candles.some((c) => typeof c.large_cvd_usd === "number" && typeof c.retail_cvd_usd === "number"),
    [candles],
  );

  const { chartData, regime, regimeColor, lastSpreadZ, zWindow, lastLarge, lastRetail } = useMemo(() => {
    const empty = {
      chartData:    [] as ChartPoint[],
      regime:       "—",
      regimeColor:  "rgba(250,250,247,0.45)",
      lastSpreadZ:  0,
      zWindow:      14,
      lastLarge:    0,
      lastRetail:   0,
    };
    if (!candles.length || !hasSplit) return empty;

    const large  = candles.map((c) => c.large_cvd_usd  ?? 0);
    const retail = candles.map((c) => c.retail_cvd_usd ?? 0);
    const w      = Math.min(28, Math.max(10, Math.floor(candles.length / 6)));

    const zL = rollingZ(large,  w);
    const zR = rollingZ(retail, w);

    /* cumulative or per-bar */
    const valL = mode === "cumulative" ? cumsum(zL) : zL;
    const valR = mode === "cumulative" ? cumsum(zR) : zR;

    const chartData: ChartPoint[] = candles.map((c, i) => ({
      ts:        fmtTs(c.unix),
      unix:      c.unix,
      cumLarge:  valL[i],
      cumRetail: valR[i],
      spread:    valL[i] - valR[i],
      rawLarge:  large[i],
      rawRetail: retail[i],
    }));

    const last = chartData[chartData.length - 1];
    const lr   = last.rawLarge;
    const rr   = last.rawRetail;

    let regime = "NEUTRAL / MIXED";
    let regimeColor = "rgba(250,250,247,0.55)";

    if (mode === "cumulative") {
      /* cumulative read — look at trend direction */
      const half = Math.floor(chartData.length / 2);
      const recentL = chartData.slice(half).map((p) => p.cumLarge);
      const recentR = chartData.slice(half).map((p) => p.cumRetail);
      const dL = recentL[recentL.length - 1] - recentL[0];
      const dR = recentR[recentR.length - 1] - recentR[0];
      if (dL > 0 && dR < 0) { regime = "ACCUMULATION — large buying into retail selling"; regimeColor = "#4ade80"; }
      else if (dL < 0 && dR > 0) { regime = "DISTRIBUTION — large selling into retail buying"; regimeColor = "#f87171"; }
      else if (dL > 0 && dR > 0) { regime = "BOTH BUYING — broad risk-on momentum"; regimeColor = "#fbbf24"; }
      else if (dL < 0 && dR < 0) { regime = "BOTH SELLING — broad risk-off pressure"; regimeColor = "#fb923c"; }
    } else {
      /* per-bar — use last raw sign */
      if (lr > 0 && rr < 0) { regime = "ACCUMULATION — large bid, retail offer"; regimeColor = "#4ade80"; }
      else if (lr < 0 && rr > 0) { regime = "DISTRIBUTION — large offer, retail bid"; regimeColor = "#f87171"; }
      else if (lr > 0 && rr > 0) { regime = "BOTH NET BUYING"; regimeColor = "#fbbf24"; }
      else if (lr < 0 && rr < 0) { regime = "BOTH NET SELLING"; regimeColor = "#fb923c"; }
    }

    return { chartData, regime, regimeColor, lastSpreadZ: last.spread, zWindow: w, lastLarge: lr, lastRetail: rr };
  }, [candles, hasSplit, mode]);

  const [syncIdx, setSyncIdx] = useState<number | null>(null);
  useEffect(() => {
    setSyncIdx((i) => {
      if (i == null) return null;
      const n = chartData.length;
      if (!n || i < 0 || i >= n) return null;
      return i;
    });
  }, [chartData.length, mode]);

  if (loading && !candles.length) {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: 400 }}>
        <span style={{ color: "rgba(250,250,247,0.45)", fontSize: 13 }}>Loading CVD data…</span>
      </div>
    );
  }

  if (!hasSplit) {
    return (
      <div style={{
        display: "flex", flexDirection: "column", alignItems: "center",
        justifyContent: "center", minHeight: 420, gap: 12, padding: 40,
      }}>
        <div style={{ fontSize: 14, fontWeight: 600, color: "rgba(250,250,247,0.55)" }}>Split CVD Not Available</div>
        <div style={{ fontSize: 11, color: "rgba(250,250,247,0.38)", textAlign: "center", maxWidth: 420, lineHeight: 1.65 }}>
          The <code style={{ color: "#d4af5e" }}>large_cvd_usd</code> and <code style={{ color: "#d4af5e" }}>retail_cvd_usd</code>{" "}
          columns are not present in the current candles. Ensure the mo_flow 1m CSVs include these fields and restart the backend.
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, paddingTop: 8 }}>

      {/* ── Regime strip ── */}
      <RegimeStrip
        regime={regime}
        regimeColor={regimeColor}
        lastSpreadZ={lastSpreadZ}
        window={zWindow}
        lastLarge={lastLarge}
        lastRetail={lastRetail}
        momentum={momentum}
      />

      {/* ── Legend pills ── */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        {[
          { color: "#d4af5e", dash: false,  label: "Large CVD (Σ Z)",  note: "Institutional — large print flow. Rising = persistent net buy by big players." },
          { color: "rgba(250,250,247,0.52)", dash: false, label: "Retail CVD (Σ Z)", note: "Everyone else — rest of tape. Diverges from large when crowd and institutions disagree." },
          { color: "rgba(96,165,250,0.75)", dash: true,  label: "Spread (Σ Z gap)",  note: "Gold minus grey. Positive = institutions leading retail. Negative = retail ahead." },
        ].map((l) => (
          <div key={l.label} style={{
            display:      "flex",
            alignItems:   "flex-start",
            gap:          10,
            padding:      "8px 14px",
            background:   "rgba(255,255,255,0.03)",
            border:       "1px solid rgba(255,255,255,0.07)",
            borderRadius: 8,
            flex:         "1 1 200px",
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 1, flexShrink: 0 }}>
              <div style={{ width: 16, height: 2.5, background: l.color, borderRadius: 1, borderTop: l.dash ? `2px dashed ${l.color}` : undefined }} />
            </div>
            <div>
              <div style={{ fontSize: 10, fontWeight: 700, color: l.color, marginBottom: 3 }}>{l.label}</div>
              <div style={{ fontSize: 9, color: "rgba(250,250,247,0.45)", lineHeight: 1.5 }}>{l.note}</div>
            </div>
          </div>
        ))}

        {/* Mode toggle */}
        <div style={{ marginLeft: "auto", display: "flex", gap: 6, flexShrink: 0 }}>
          {(["cumulative", "perbar"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              style={{
                padding:      "5px 12px",
                borderRadius: 5,
                border:       `1px solid ${mode === m ? "rgba(212,175,94,0.45)" : "rgba(255,255,255,0.12)"}`,
                background:   mode === m ? "rgba(212,175,94,0.10)" : "rgba(255,255,255,0.03)",
                color:        mode === m ? "#d4af5e" : "rgba(250,250,247,0.55)",
                fontSize:     10,
                fontWeight:   mode === m ? 700 : 400,
                cursor:       "pointer",
                letterSpacing: "0.04em",
              }}
            >
              {m === "cumulative" ? "Cumulative ΣZ" : "Per-bar Z"}
            </button>
          ))}
        </div>
      </div>

      {/* ── Price + CVD: shared hover index; price panel a bit taller ─ */}
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }} onMouseLeave={() => setSyncIdx(null)}>
      {/* ── Price chart (lightweight-charts) ── */}
      <div style={{
        background:   "#111111",
        border:       "1px solid rgba(255,255,255,0.07)",
        borderRadius: 10,
        overflow:     "hidden",
        height:       CVD_PRICE_CHART_H,
        position:     "relative",
      }}>
        <div style={{
          position:     "absolute",
          top:          10,
          left:         14,
          zIndex:       5,
          fontSize:     10,
          fontWeight:   600,
          color:        "rgba(250,250,247,0.55)",
          letterSpacing: "0.06em",
          pointerEvents: "none",
        }}>
          PRICE — 15m
        </div>
        <PriceChart candles={candles} syncIndex={syncIdx} onSyncIndexChange={setSyncIdx} />
      </div>

      {/* ── CVD Divergence chart (title overlay; shorter than price panel) ── */}
      <div style={{
        background:   "#111111",
        border:       "1px solid rgba(255,255,255,0.07)",
        borderRadius: 10,
        overflow:     "hidden",
        height:       CVD_LINE_CHART_H,
        position:     "relative",
      }}>
        <div style={{
          position:      "absolute",
          top:           8,
          left:          14,
          right:         14,
          zIndex:        5,
          pointerEvents: "none",
        }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: "rgba(250,250,247,0.92)", letterSpacing: "-0.01em" }}>
            {mode === "cumulative" ? "Cumulative Z-score Divergence" : "Per-bar Z-score"}
          </div>
          <div style={{ fontSize: 9, color: "rgba(250,250,247,0.38)", marginTop: 3, lineHeight: 1.45 }}>
            {mode === "cumulative"
              ? "Sustained drift shows conviction — gap between lines = persistent disagreement between institutions and retail"
              : "Raw per-bar signal — each bar's flow vs its own trailing history"}
          </div>
        </div>

        <div style={{ position: "absolute", left: 6, right: 4, top: 52, bottom: 4 }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={chartData}
            margin={{ top: 4, right: 10, left: 0, bottom: 2 }}
            onMouseMove={(state) => {
              const raw = state.activeTooltipIndex ?? state.activeIndex;
              const idx = parseActiveBarIndex(raw);
              setSyncIdx(idx);
            }}
          >
            <defs>
              <linearGradient id="spreadFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%"  stopColor="rgba(96,165,250,0.18)" />
                <stop offset="100%" stopColor="rgba(96,165,250,0.02)" />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="2 8" stroke="rgba(255,255,255,0.05)" vertical={false} />
            <XAxis
              dataKey="ts"
              tick={{ fill: "rgba(250,250,247,0.38)", fontSize: 9 }}
              minTickGap={52}
              tickLine={false}
              axisLine={{ stroke: "rgba(255,255,255,0.08)" }}
            />
            <YAxis
              domain={["auto", "auto"]}
              tick={{ fill: "rgba(250,250,247,0.38)", fontSize: 9 }}
              width={36}
              tickLine={false}
              axisLine={false}
              tickFormatter={(v) => v.toFixed(0)}
            />
            <Tooltip content={<CvdTooltip />} />
            <ReferenceLine y={0} stroke="rgba(255,255,255,0.18)" strokeDasharray="4 4" />
            {syncIdx != null && chartData[syncIdx] != null && (
              <ReferenceLine
                x={chartData[syncIdx].ts}
                stroke="#d4af5e"
                strokeWidth={1}
                strokeOpacity={0.85}
              />
            )}

            {/* Spread area (behind lines) */}
            <Area
              type="monotone"
              dataKey="spread"
              name="Spread (Z)"
              stroke="rgba(96,165,250,0.6)"
              strokeWidth={1}
              strokeDasharray="5 3"
              fill="url(#spreadFill)"
              dot={false}
              isAnimationActive={false}
            />

            {/* Retail Z */}
            <Line
              type="monotone"
              dataKey="cumRetail"
              name="Retail Z"
              stroke="rgba(250,250,247,0.50)"
              strokeWidth={1.6}
              dot={false}
              isAnimationActive={false}
              activeDot={{ r: 3, fill: "rgba(250,250,247,0.85)", stroke: "#111" }}
            />

            {/* Large Z — gold, slightly thicker so it reads over the grey */}
            <Line
              type="monotone"
              dataKey="cumLarge"
              name="Large Z"
              stroke="#d4af5e"
              strokeWidth={2.2}
              dot={false}
              isAnimationActive={false}
              activeDot={{ r: 3.5, fill: "#d4af5e", stroke: "#111" }}
            />
          </ComposedChart>
        </ResponsiveContainer>
        </div>
      </div>
      </div>

      {/* ── Context: what to look for ── */}
      <div style={{
        display:      "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
        gap:          8,
      }}>
        {[
          { sig: "Gold rising, grey flat/falling", interp: "Institutions accumulating into retail indifference or selling", color: "#4ade80" },
          { sig: "Grey rising, gold flat/falling",  interp: "Retail FOMO into smart money exit — classic distribution", color: "#f87171" },
          { sig: "Both rising, gap widening",        interp: "True risk-on — broad participation, trend likely sustained", color: "#fbbf24" },
          { sig: "Gold falling faster than grey",    interp: "Institutional selling pressure — watch for flush down", color: "#fb923c" },
          { sig: "Lines converging",                 interp: "Flow disagreement resolving — potential trend transition", color: "rgba(250,250,247,0.55)" },
          { sig: "Spread crosses zero",              interp: "Momentum shift: institutions switched from leading to lagging", color: "rgba(96,165,250,0.75)" },
        ].map((item) => (
          <div key={item.sig} style={{
            padding:      "10px 14px",
            background:   "rgba(255,255,255,0.02)",
            border:       "1px solid rgba(255,255,255,0.06)",
            borderRadius: 8,
          }}>
            <div style={{ fontSize: 9, fontWeight: 800, color: item.color, marginBottom: 4, letterSpacing: "0.04em" }}>{item.sig}</div>
            <div style={{ fontSize: 10, color: "rgba(250,250,247,0.48)", lineHeight: 1.5 }}>{item.interp}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
