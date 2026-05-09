/**
 * OIAnalysisPanel — Dedicated Open Interest analysis tab
 *
 * Series are aggregated to 15m from underlying 5m OI rows + 5m OHLC candles.
 * Main chart: OI (area, left axis) + Price close (line, right axis) for divergence read.
 */
import { useId, useMemo } from "react";
import {
  Area,
  Bar,
  BarChart,
  XAxis,
  YAxis,
  ResponsiveContainer,
  Tooltip,
  Cell,
  ReferenceLine,
  CartesianGrid,
  ComposedChart,
  Line,
} from "recharts";
import type { HeatmapCandle, HeatmapData, OiPoint } from "../../hooks/useFundamentals";

const FIFTEEN_MIN_S = 15 * 60;

/* ═══════════════════════════════════════════════════════════════════
   TYPES & HELPERS
   ═══════════════════════════════════════════════════════════════════ */
type Props = { data: HeatmapData | null; loading: boolean };

type ChartPoint = {
  ts:    string;
  unix:  number;
  oi:    number;
  price: number | null;
  delta: number;
  trend: string;
};

function fmtTs(unix: number): string {
  return new Date(unix * 1000).toISOString().slice(11, 16);
}

function fmtOiB(v: number): string {
  if (Math.abs(v) >= 1) return `${v.toFixed(3)}B`;
  return `${(v * 1000).toFixed(0)}M`;
}

function fmtPrice(v: number): string {
  if (v >= 1000) return `$${v.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
  if (v >= 1) return `$${v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  return `$${v.toFixed(4)}`;
}

function bucketStart15m(unix: number): number {
  return Math.floor(unix / FIFTEEN_MIN_S) * FIFTEEN_MIN_S;
}

/** Collapse 5m OI rows into 15m buckets: OI = period close, Δ = % change open→close within bucket */
function aggregateOiTo15m(history: OiPoint[]): Omit<ChartPoint, "price">[] {
  if (!history.length) return [];
  const sorted = [...history].sort((a, b) => a.unix - b.unix);
  const byBucket = new Map<number, OiPoint[]>();
  for (const p of sorted) {
    const b = bucketStart15m(p.unix);
    const arr = byBucket.get(b) ?? [];
    arr.push(p);
    byBucket.set(b, arr);
  }
  const keys = [...byBucket.keys()].sort((a, b) => a - b);
  return keys.map((b) => {
    const arr = byBucket.get(b)!;
    const first = arr[0];
    const last  = arr[arr.length - 1];
    const oiOpen  = first.oi_b;
    const oiClose = last.oi_b;
    const delta   = oiOpen !== 0 ? ((oiClose - oiOpen) / oiOpen) * 100 : 0;
    return {
      ts:    fmtTs(b),
      unix:  b,
      oi:    oiClose,
      delta,
      trend: last.trend ?? "",
    };
  });
}

/** 5m OHLC → 15m close per bucket (aligned unix = bucket start) */
function candleCloseByBucket15m(candles: HeatmapCandle[]): Map<number, number> {
  if (!candles.length) return new Map();
  const sorted = [...candles].sort((a, b) => a.unix - b.unix);
  const byBucket = new Map<number, HeatmapCandle[]>();
  for (const c of sorted) {
    const b = bucketStart15m(c.unix);
    const arr = byBucket.get(b) ?? [];
    arr.push(c);
    byBucket.set(b, arr);
  }
  const out = new Map<number, number>();
  for (const [b, arr] of byBucket) {
    out.set(b, arr[arr.length - 1].c);
  }
  return out;
}

/** Merge OI 15m rows with price; forward-fill price when candle bucket missing */
function mergeOiPrice(points: Omit<ChartPoint, "price">[], priceMap: Map<number, number>): ChartPoint[] {
  let lastPrice: number | null = null;
  return points.map((p) => {
    const px = priceMap.get(p.unix);
    if (px != null && Number.isFinite(px)) lastPrice = px;
    return { ...p, price: px ?? lastPrice };
  });
}

/* ═══════════════════════════════════════════════════════════════════
   TOOLTIP
   ═══════════════════════════════════════════════════════════════════ */
function OiPriceTooltip({ active, payload, label }: {
  active?: boolean;
  payload?: Array<{ color: string; name: string; value: unknown; dataKey?: string }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div style={{
      background:   "var(--t-surface, #171717)",
      border:       "1px solid rgba(255,255,255,0.10)",
      borderRadius: 6,
      padding:      "8px 12px",
      fontSize:     10,
      fontFamily:   "var(--t-font-mono, monospace)",
    }}>
      <div style={{ color: "rgba(250,250,247,0.52)", marginBottom: 6, fontFamily: "var(--t-font-sans, sans-serif)" }}>{label}</div>
      {payload.map((p, i) => {
        const v = p.value;
        let text: string;
        if (p.dataKey === "price" || p.name === "Price") {
          text = typeof v === "number" && Number.isFinite(v) ? fmtPrice(v) : "—";
        } else if (String(p.name).includes("Δ") || p.dataKey === "delta") {
          text = typeof v === "number" ? `${v.toFixed(3)}%` : String(v);
        } else {
          text = typeof v === "number" ? fmtOiB(v) : String(v);
        }
        return (
          <div key={i} style={{ display: "flex", gap: 12, justifyContent: "space-between", color: p.color }}>
            <span style={{ fontFamily: "var(--t-font-sans, sans-serif)", color: "rgba(250,250,247,0.55)" }}>{p.name}</span>
            <span style={{ fontWeight: 700 }}>{text}</span>
          </div>
        );
      })}
    </div>
  );
}

function OiTooltip({ active, payload, label }: {
  active?: boolean;
  payload?: Array<{ color: string; name: string; value: unknown }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div style={{
      background:   "var(--t-surface, #171717)",
      border:       "1px solid rgba(255,255,255,0.10)",
      borderRadius: 6,
      padding:      "8px 12px",
      fontSize:     10,
      fontFamily:   "var(--t-font-mono, monospace)",
    }}>
      <div style={{ color: "rgba(250,250,247,0.52)", marginBottom: 6, fontFamily: "var(--t-font-sans, sans-serif)" }}>{label}</div>
      {payload.map((p, i) => (
        <div key={i} style={{ display: "flex", gap: 12, justifyContent: "space-between", color: p.color }}>
          <span style={{ fontFamily: "var(--t-font-sans, sans-serif)", color: "rgba(250,250,247,0.55)" }}>{p.name}</span>
          <span style={{ fontWeight: 700 }}>
            {typeof p.value === "number"
              ? p.name.includes("Δ") ? `${p.value.toFixed(3)}%` : fmtOiB(p.value)
              : String(p.value)}
          </span>
        </div>
      ))}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════
   STAT CARD
   ═══════════════════════════════════════════════════════════════════ */
function StatCard({ label, value, sub, color }: {
  label: string;
  value: string;
  sub?: string;
  color?: string;
}) {
  return (
    <div style={{ padding: "14px 20px", background: "var(--t-surface, #171717)" }}>
      <div style={{ fontSize: 9, color: "rgba(250,250,247,0.48)", letterSpacing: "0.1em", marginBottom: 6, textTransform: "uppercase" }}>
        {label}
      </div>
      <div style={{
        fontSize:       17,
        fontWeight:      700,
        color:           color ?? "rgba(250,250,247,0.90)",
        fontFamily:      "var(--t-font-mono, monospace)",
        letterSpacing:   "-0.01em",
      }}>
        {value}
      </div>
      {sub && (
        <div style={{ fontSize: 9, color: "rgba(250,250,247,0.38)", marginTop: 3 }}>{sub}</div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════
   MAIN
   ═══════════════════════════════════════════════════════════════════ */
export function OIAnalysisPanel({ data, loading }: Props) {
  const gradId = useId().replace(/:/g, "");

  const points15 = useMemo((): ChartPoint[] => {
    if (!data?.oi_history?.length) return [];
    const oi15 = aggregateOiTo15m(data.oi_history);
    const priceMap = candleCloseByBucket15m(data.candles ?? []);
    return mergeOiPrice(oi15, priceMap);
  }, [data]);

  const stats = useMemo(() => {
    if (!points15.length) return null;
    const oiVals = points15.map((p) => p.oi);
    const latest = oiVals[oiVals.length - 1];
    const first  = oiVals[0];
    const change = first ? ((latest - first) / first) * 100 : 0;
    const maxOi  = Math.max(...oiVals);
    const minOi  = Math.min(...oiVals);
    const posD   = points15.filter((p) => p.delta > 0).length;
    const negD   = points15.filter((p) => p.delta < 0).length;
    const avgD   = points15.reduce((s, p) => s + p.delta, 0) / points15.length;
    const withPx = points15.filter((p) => p.price != null).length;
    return { latest, change, maxOi, minOi, posDeltas: posD, negDeltas: negD, avgDelta: avgD, bars: points15.length, withPx };
  }, [points15]);

  if (loading && !data) {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: 400 }}>
        <span style={{ color: "rgba(250,250,247,0.45)", fontSize: 13 }}>Loading OI data…</span>
      </div>
    );
  }

  if (!points15.length) {
    return (
      <div style={{
        display:        "flex",
        flexDirection:  "column",
        alignItems:     "center",
        justifyContent: "center",
        minHeight:      400,
        gap:            12,
        padding:        32,
      }}>
        <svg width={48} height={48} viewBox="0 0 24 24" fill="none" stroke="rgba(212,175,94,0.4)" strokeWidth={1.5} strokeLinecap="round">
          <path d="M3 3v18h18" /><path d="M7 16l4-4 4 4 4-4" />
        </svg>
        <div style={{ color: "rgba(250,250,247,0.52)", fontSize: 14, fontWeight: 600 }}>No OI History Available</div>
        <div style={{ color: "rgba(250,250,247,0.38)", fontSize: 11, textAlign: "center", maxWidth: 360, lineHeight: 1.6 }}>
          OI history populates from the 5m heatmap CSV writer once the backend has run at least one full collection cycle.
        </div>
      </div>
    );
  }

  const changeColor   = (stats?.change ?? 0) >= 0 ? "#4ade80" : "#f87171";
  const avgDeltaColor = (stats?.avgDelta ?? 0) >= 0 ? "#4ade80" : "#f87171";
  const hasPriceOverlay = (stats?.withPx ?? 0) > 0;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, paddingTop: 8 }}>

      <div style={{
        display:              "grid",
        gridTemplateColumns:  "repeat(auto-fit, minmax(120px, 1fr))",
        gap:                  1,
        background:           "rgba(255,255,255,0.04)",
        border:               "1px solid rgba(255,255,255,0.06)",
        borderRadius:         10,
        overflow:             "hidden",
      }}>
        <StatCard
          label="Current OI"
          value={stats ? fmtOiB(stats.latest) : "—"}
          color="#d4af5e"
          sub={data?.oi_trend?.replace(/_/g, " ")}
        />
        <StatCard
          label="Session Change"
          value={stats ? `${stats.change >= 0 ? "+" : ""}${stats.change.toFixed(2)}%` : "—"}
          color={changeColor}
        />
        <StatCard
          label="Session High"
          value={stats ? fmtOiB(stats.maxOi) : "—"}
          color="rgba(250,250,247,0.78)"
        />
        <StatCard
          label="Session Low"
          value={stats ? fmtOiB(stats.minOi) : "—"}
          color="rgba(250,250,247,0.78)"
        />
        <StatCard
          label="OI Builds"
          value={stats ? String(stats.posDeltas) : "—"}
          color="#4ade80"
          sub="15m expansion"
        />
        <StatCard
          label="OI Unwinds"
          value={stats ? String(stats.negDeltas) : "—"}
          color="#f87171"
          sub="15m contraction"
        />
        <StatCard
          label="Avg Δ / 15m"
          value={stats ? `${stats.avgDelta >= 0 ? "+" : ""}${stats.avgDelta.toFixed(3)}%` : "—"}
          color={avgDeltaColor}
          sub={`${stats?.bars ?? 0} bars @ 15m`}
        />
      </div>

      {/* OI + Price overlay */}
      <div style={{
        background:   "var(--t-surface, #171717)",
        border:       "1px solid rgba(255,255,255,0.06)",
        borderRadius: 10,
        padding:      "16px 16px 8px",
      }}>
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 10, gap: 16, flexWrap: "wrap" }}>
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: "rgba(250,250,247,0.92)", letterSpacing: "-0.01em" }}>
              Open Interest vs Price (15m)
            </div>
            <div style={{ fontSize: 10, color: "rgba(250,250,247,0.48)", marginTop: 4, maxWidth: 560, lineHeight: 1.5 }}>
              Gold area = OI (B, left axis). Grey line = candle close (right axis). Divergence: OI rising while price falls often signals short buildup; OI falling into a rally can mean short covering.
            </div>
            <div style={{ fontSize: 10, color: "rgba(250,250,247,0.42)", marginTop: 4 }}>
              {data?.symbol} · {points15.length} bars · aggregated from 5m feed
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 14, flexShrink: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span style={{ width: 14, height: 3, background: "#d4af5e", borderRadius: 1 }} />
              <span style={{ fontSize: 9, color: "rgba(250,250,247,0.48)", letterSpacing: "0.08em" }}>OI</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span style={{ width: 14, height: 2, background: "rgba(250,250,247,0.55)", borderRadius: 1 }} />
              <span style={{ fontSize: 9, color: "rgba(250,250,247,0.48)", letterSpacing: "0.08em" }}>PRICE</span>
            </div>
            {data?.oi_trend && (
              <span style={{
                fontSize:       10,
                fontWeight:    700,
                letterSpacing: "0.06em",
                color:          data.oi_trend.includes("INCR") ? "#4ade80" : data.oi_trend.includes("DECR") ? "#f87171" : "rgba(250,250,247,0.55)",
                background:     data.oi_trend.includes("INCR") ? "rgba(74,222,128,0.1)" : data.oi_trend.includes("DECR") ? "rgba(248,113,113,0.1)" : "rgba(255,255,255,0.05)",
                border:         `1px solid ${data.oi_trend.includes("INCR") ? "rgba(74,222,128,0.25)" : data.oi_trend.includes("DECR") ? "rgba(248,113,113,0.25)" : "rgba(255,255,255,0.08)"}`,
                borderRadius:   4,
                padding:        "3px 10px",
              }}>
                {data.oi_trend.replace(/_/g, " ")}
              </span>
            )}
          </div>
        </div>

        {!hasPriceOverlay && (
          <div style={{ fontSize: 10, color: "rgba(251,191,36,0.85)", marginBottom: 8 }}>
            No aligned 5m candles in payload — price overlay unavailable. Heatmap candles will enable the grey line once present.
          </div>
        )}

        <ResponsiveContainer width="100%" height={240}>
          <ComposedChart data={points15} margin={{ top: 6, right: 8, bottom: 2, left: 2 }}>
            <defs>
              <linearGradient id={`oiGrad-${gradId}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%"  stopColor="#d4af5e" stopOpacity={0.38} />
                <stop offset="85%" stopColor="#d4af5e" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="2 6" stroke="rgba(255,255,255,0.04)" vertical={false} />
            <XAxis
              dataKey="ts"
              tick={{ fill: "rgba(250,250,247,0.38)", fontSize: 9 }}
              minTickGap={40}
              tickLine={false}
              axisLine={{ stroke: "rgba(255,255,255,0.08)" }}
            />
            <YAxis
              yAxisId="left"
              domain={["auto", "auto"]}
              tick={{ fill: "rgba(212,175,94,0.75)", fontSize: 9 }}
              width={44}
              tickFormatter={fmtOiB}
              tickLine={false}
              axisLine={false}
            />
            {hasPriceOverlay && (
              <YAxis
                yAxisId="right"
                orientation="right"
                domain={["auto", "auto"]}
                tick={{ fill: "rgba(250,250,247,0.42)", fontSize: 9 }}
                width={52}
                tickFormatter={(v) => `$${Number(v).toFixed(0)}`}
                tickLine={false}
                axisLine={false}
              />
            )}
            <Tooltip content={<OiPriceTooltip />} />
            <Area
              yAxisId="left"
              type="monotone"
              dataKey="oi"
              name="OI"
              stroke="#d4af5e"
              strokeWidth={1.8}
              fill={`url(#oiGrad-${gradId})`}
              dot={false}
              isAnimationActive={false}
              activeDot={{ r: 3, fill: "#d4af5e", stroke: "#111" }}
            />
            {hasPriceOverlay && (
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="price"
                name="Price"
                stroke="rgba(250,250,247,0.55)"
                strokeWidth={1.4}
                dot={false}
                connectNulls
                isAnimationActive={false}
                activeDot={{ r: 3, fill: "rgba(250,250,247,0.85)", stroke: "#111" }}
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {/* OI Δ per 15m bar */}
      <div style={{
        background:   "var(--t-surface, #171717)",
        border:       "1px solid rgba(255,255,255,0.06)",
        borderRadius: 10,
        padding:      "16px 16px 8px",
      }}>
        <div style={{ marginBottom: 12 }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: "rgba(250,250,247,0.92)", letterSpacing: "-0.01em" }}>
            OI change per 15m bar
          </div>
          <div style={{ fontSize: 10, color: "rgba(250,250,247,0.48)", marginTop: 4 }}>
            % change in OI from the first 5m tick of the bucket to the last (same window as the chart above).
          </div>
        </div>
        <ResponsiveContainer width="100%" height={130}>
          <BarChart data={points15} margin={{ top: 4, right: 8, bottom: 0, left: 2 }}>
            <CartesianGrid strokeDasharray="2 6" stroke="rgba(255,255,255,0.04)" vertical={false} />
            <XAxis
              dataKey="ts"
              tick={{ fill: "rgba(250,250,247,0.38)", fontSize: 9 }}
              minTickGap={40}
              tickLine={false}
              axisLine={{ stroke: "rgba(255,255,255,0.08)" }}
            />
            <YAxis
              tick={{ fill: "rgba(250,250,247,0.38)", fontSize: 9 }}
              width={46}
              tickFormatter={(v) => `${v.toFixed(2)}%`}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip content={<OiTooltip />} />
            <ReferenceLine y={0} stroke="rgba(255,255,255,0.12)" strokeWidth={1} />
            <Bar dataKey="delta" name="Δ OI %" isAnimationActive={false} radius={[1, 1, 0, 0]}>
              {points15.map((p, i) => (
                <Cell
                  key={i}
                  fill={p.delta >= 0.01 ? "#4ade80" : p.delta <= -0.01 ? "#f87171" : "rgba(250,250,247,0.18)"}
                  fillOpacity={0.85}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div style={{
        background:   "var(--t-surface, #171717)",
        border:       "1px solid rgba(255,255,255,0.06)",
        borderRadius: 10,
        padding:      "14px 20px",
        display:      "flex",
        gap:          28,
        flexWrap:     "wrap",
      }}>
        {[
          { label: "OI ↑ + Price ↑", meaning: "New longs entering — trend continuation", color: "#4ade80" },
          { label: "OI ↑ + Price ↓", meaning: "New shorts entering — bearish conviction", color: "#f87171" },
          { label: "OI ↓ + Price ↑", meaning: "Shorts covering — squeeze potential", color: "#fbbf24" },
          { label: "OI ↓ + Price ↓", meaning: "Longs exiting — distribution / weak hands", color: "rgba(250,250,247,0.48)" },
        ].map((guide) => (
          <div key={guide.label} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <span style={{ fontSize: 10, fontWeight: 700, color: guide.color, letterSpacing: "0.04em" }}>{guide.label}</span>
            <span style={{ fontSize: 10, color: "rgba(250,250,247,0.48)" }}>{guide.meaning}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
