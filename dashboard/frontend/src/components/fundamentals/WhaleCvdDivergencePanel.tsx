/**
 * WhaleCvdDivergencePanel — Large vs retail CVD with rolling Z-score overlay
 *
 * Raw USD scales differ by orders of magnitude; we plot rolling Z-scores so
 * direction/intensity are comparable. Divergence strip reads last bar regime.
 */
import { useMemo } from "react";
import {
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Acceleration, MomentumStack, OFCandle, Trajectory } from "../../hooks/useFundamentals";

type Props = {
  candles:        OFCandle[];
  momentum:       MomentumStack | null;
  trajectory:     Trajectory | null;
  acceleration:   Acceleration | null;
};

function mean(a: number[]): number {
  if (!a.length) return 0;
  return a.reduce((s, x) => s + x, 0) / a.length;
}

function stdSample(a: number[]): number {
  if (a.length < 2) return 0;
  const m = mean(a);
  return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1));
}

/** Rolling Z of each point vs trailing window (inclusive). */
function rollingZ(values: number[], window: number): number[] {
  const n = values.length;
  const out = new Array(n).fill(0);
  const w = Math.max(3, window);
  for (let i = 0; i < n; i++) {
    const lo = Math.max(0, i - w + 1);
    const slice = values.slice(lo, i + 1);
    const m = mean(slice);
    const s = stdSample(slice);
    out[i] = s < 1e-12 ? 0 : (values[i] - m) / s;
  }
  return out;
}

function fmtTs(unix: number): string {
  return new Date(unix * 1000).toISOString().slice(11, 16);
}

function fmtUsdK(v: number): string {
  const a = Math.abs(v);
  if (a >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
  if (a >= 1e3) return `${(v / 1e3).toFixed(0)}K`;
  return `${v.toFixed(0)}`;
}

function CvdZTooltip({ active, payload, label }: {
  active?: boolean;
  payload?: Array<{ dataKey?: string; name?: string; value?: number; color?: string; payload?: { rawLarge?: number; rawRetail?: number } }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload as { rawLarge?: number; rawRetail?: number } | undefined;
  return (
    <div style={{
      background:   "#141414",
      border:         "1px solid rgba(255,255,255,0.10)",
      borderRadius:   6,
      fontSize:       10,
      padding:        "8px 10px",
      fontFamily:     "monospace",
    }}>
      <div style={{ color: "rgba(250,250,247,0.5)", marginBottom: 6 }}>{label}</div>
      {payload.map((p, i) => {
        const v = p.value ?? 0;
        const nm = String(p.name ?? p.dataKey ?? "");
        const sigma = nm.includes("Spread") ? "" : "σ";
        const sign = v > 0 ? "+" : "";
        return (
          <div key={i} style={{ display: "flex", justifyContent: "space-between", gap: 16, color: p.color }}>
            <span>{nm}</span>
            <span style={{ fontWeight: 700 }}>{sign}{v.toFixed(2)}{sigma}</span>
          </div>
        );
      })}
      {row && typeof row.rawLarge === "number" && (
        <div style={{ marginTop: 8, paddingTop: 8, borderTop: "1px solid rgba(255,255,255,0.08)", color: "rgba(250,250,247,0.45)", fontSize: 9 }}>
          Raw bar: large {fmtUsdK(row.rawLarge)} · retail {fmtUsdK(row.rawRetail ?? 0)}
        </div>
      )}
    </div>
  );
}

const EXPLAIN: Array<{ title: string; line: string }> = [
  {
    title: "Large CVD",
    line: "Whale-size prints only — buy minus sell on large tickets for each bar (summed from 1m).",
  },
  {
    title: "Retail CVD",
    line: "Everyone else — the rest of the tape. Same bar window, opposite side of the size filter.",
  },
  {
    title: "Z-score lines",
    line: "Rolling mean & σ on each series so $50M and $500K sit on one scale — compare direction, not notional.",
  },
  {
    title: "Spread",
    line: "Gold trace = large Z minus retail Z: persistent gap means institutions and crowd are leaning opposite ways.",
  },
];

function InsightStrip({
  momentum,
  trajectory,
  acceleration,
}: {
  momentum:     MomentumStack | null;
  trajectory:   Trajectory | null;
  acceleration: Acceleration | null;
}) {
  const parts: string[] = [];
  if (momentum?.verdict) parts.push(momentum.verdict.replace(/_/g, " "));
  if (trajectory) {
    parts.push(`${trajectory.aligned ? "Aligned" : "Divergent"} 15m/1h`);
  }
  if (acceleration?.interpretation) {
    parts.push(acceleration.interpretation.replace(/_/g, " "));
  }
  if (!parts.length) return null;
  return (
    <div style={{
      marginTop:      10,
      paddingTop:     10,
      borderTop:      "1px solid rgba(255,255,255,0.06)",
      fontSize:       10,
      color:          "rgba(250,250,247,0.45)",
      letterSpacing:  "0.04em",
    }}>
      {parts.join(" · ")}
    </div>
  );
}

export function WhaleCvdDivergencePanel({
  candles,
  momentum,
  trajectory,
  acceleration,
}: Props) {
  const hasSplit = useMemo(
    () =>
      candles.some(
        (c) => typeof c.large_cvd_usd === "number" && typeof c.retail_cvd_usd === "number",
      ),
    [candles],
  );

  const { chartData, zWindow, regime, regimeColor, lastSpreadZ, lastLarge, lastRetail } = useMemo(() => {
    if (!candles.length || !hasSplit) {
      return {
        chartData:    [] as Array<{
          ts: string; zLarge: number; zRetail: number; spread: number;
          rawLarge: number; rawRetail: number;
        }>,
        zWindow:      12,
        regime:       "—",
        regimeColor:  "rgba(250,250,247,0.45)",
        lastSpreadZ:  0,
        lastLarge:    0,
        lastRetail:   0,
      };
    }
    const large  = candles.map((c) => c.large_cvd_usd ?? 0);
    const retail = candles.map((c) => c.retail_cvd_usd ?? 0);
    const w      = Math.min(24, Math.max(10, Math.floor(candles.length / 5)));
    const zL     = rollingZ(large, w);
    const zR     = rollingZ(retail, w);
    const chartData = candles.map((c, i) => ({
      ts:        fmtTs(c.unix),
      zLarge:    zL[i],
      zRetail:   zR[i],
      spread:    zL[i] - zR[i],
      rawLarge:  large[i],
      rawRetail: retail[i],
    }));
    const last = chartData[chartData.length - 1];
    const lr   = last.rawLarge;
    const rr   = last.rawRetail;
    let regime = "NEUTRAL / MIXED";
    let regimeColor = "rgba(250,250,247,0.55)";
    if (lr > 0 && rr < 0) {
      regime = "ACCUMULATION — large bid, retail offer";
      regimeColor = "#4ade80";
    } else if (lr < 0 && rr > 0) {
      regime = "DISTRIBUTION — large offer, retail bid";
      regimeColor = "#f87171";
    } else if (lr > 0 && rr > 0) {
      regime = "BOTH NET BUYING — risk-on skew";
      regimeColor = "#fbbf24";
    } else if (lr < 0 && rr < 0) {
      regime = "BOTH NET SELLING — risk-off skew";
      regimeColor = "#fb923c";
    }
    return {
      chartData,
      zWindow:     w,
      regime,
      regimeColor,
      lastSpreadZ: last.spread,
      lastLarge:   lr,
      lastRetail:  rr,
    };
  }, [candles, hasSplit]);

  const meterPos = Math.max(-1, Math.min(1, lastSpreadZ / 2.5));

  return (
    <div style={{
      borderTop:    "1px solid rgba(255,255,255,0.07)",
      background: "rgba(0,0,0,0.22)",
      flexShrink:   0,
    }}>
      <div style={{ padding: "14px 18px 10px" }}>
        <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", color: "rgba(250,250,247,0.48)" }}>
          INSTITUTIONAL VS RETAIL CVD
        </div>
        <div style={{ fontSize: 12, fontWeight: 600, color: "rgba(250,250,247,0.92)", marginTop: 4 }}>
          Rolling Z-score — same chart, comparable flow
        </div>
      </div>

      {/* One-liner explain grid */}
      <div style={{
        display:               "grid",
        gridTemplateColumns:   "repeat(auto-fit, minmax(200px, 1fr))",
        gap:                   8,
        padding:               "0 18px 14px",
      }}>
        {EXPLAIN.map((e) => (
          <div
            key={e.title}
            style={{
              background:   "rgba(255,255,255,0.03)",
              border:         "1px solid rgba(255,255,255,0.07)",
              borderRadius:   8,
              padding:        "10px 12px",
            }}
          >
            <div style={{ fontSize: 9, fontWeight: 800, letterSpacing: "0.1em", color: "#d4af5e", marginBottom: 4 }}>
              {e.title}
            </div>
            <div style={{ fontSize: 10, color: "rgba(250,250,247,0.52)", lineHeight: 1.45 }}>
              {e.line}
            </div>
          </div>
        ))}
      </div>

      {!hasSplit && (
        <div style={{ padding: "0 18px 20px", fontSize: 11, color: "rgba(251,191,36,0.88)", lineHeight: 1.5 }}>
          Mo_flow 1m CSVs need <code style={{ color: "rgba(250,250,247,0.7)" }}>large_cvd_usd</code> and{" "}
          <code style={{ color: "rgba(250,250,247,0.7)" }}>retail_cvd_usd</code> columns, then re-run the fundamentals
          pipeline so candles carry split CVD per bar.
        </div>
      )}

      {hasSplit && chartData.length > 0 && (
        <>
          {/* Divergence readout */}
          <div style={{
            margin:         "0 18px 12px",
            padding:        "12px 14px",
            background:     "rgba(10,10,10,0.85)",
            border:         "1px solid rgba(255,255,255,0.08)",
            borderRadius:   8,
            display:        "flex",
            flexWrap:       "wrap",
            alignItems:     "center",
            gap:            16,
          }}>
            <div style={{ flex: "1 1 200px" }}>
              <div style={{ fontSize: 9, color: "rgba(250,250,247,0.42)", letterSpacing: "0.1em", marginBottom: 4 }}>
                LAST BAR — RAW USD (context only)
              </div>
              <div style={{ fontFamily: "monospace", fontSize: 11, color: "rgba(250,250,247,0.72)" }}>
                Large <span style={{ color: "#d4af5e" }}>{fmtUsdK(lastLarge)}</span>
                {" · "}
                Retail <span style={{ color: "rgba(250,250,247,0.55)" }}>{fmtUsdK(lastRetail)}</span>
              </div>
            </div>
            <div style={{ flex: "1 1 220px" }}>
              <div style={{ fontSize: 9, color: "rgba(250,250,247,0.42)", letterSpacing: "0.1em", marginBottom: 4 }}>
                DIVERGENCE READ (Z-spread now)
              </div>
              <div style={{ fontSize: 12, fontWeight: 700, color: regimeColor }}>{regime}</div>
              <div style={{ fontSize: 10, color: "rgba(250,250,247,0.45)", marginTop: 2 }}>
                Z-spread: {lastSpreadZ >= 0 ? "+" : ""}{lastSpreadZ.toFixed(2)}σ · window {zWindow} bars
              </div>
            </div>
            {/* Meter: -1 … +1 from Z-spread */}
            <div style={{ flex: "1 1 180px", minWidth: 160 }}>
              <div style={{ fontSize: 9, color: "rgba(250,250,247,0.42)", letterSpacing: "0.1em", marginBottom: 6 }}>
                INST. VS RETAIL (Z)
              </div>
              <div style={{ position: "relative", height: 8, borderRadius: 4, background: "linear-gradient(90deg, rgba(248,113,113,0.35) 0%, rgba(255,255,255,0.08) 50%, rgba(74,222,128,0.35) 100%)" }}>
                <div style={{
                  position:      "absolute",
                  top:           -3,
                  width:         3,
                  height:        14,
                  borderRadius:  1,
                  background:    "#fafaf7",
                  left:          `calc(${(meterPos + 1) / 2 * 100}% - 1.5px)`,
                  boxShadow:     "0 0 8px rgba(212,175,94,0.5)",
                }} />
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 8, color: "rgba(250,250,247,0.32)", marginTop: 4 }}>
                <span>Retail stronger</span>
                <span>Large stronger</span>
              </div>
            </div>
          </div>

          <div style={{ padding: "0 12px 8px", height: 240 }}>
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 6" stroke="rgba(255,255,255,0.05)" vertical={false} />
                <XAxis
                  dataKey="ts"
                  tick={{ fill: "rgba(250,250,247,0.38)", fontSize: 9 }}
                  minTickGap={48}
                  tickLine={false}
                  axisLine={{ stroke: "rgba(255,255,255,0.08)" }}
                />
                <YAxis
                  domain={["auto", "auto"]}
                  tick={{ fill: "rgba(250,250,247,0.38)", fontSize: 9 }}
                  width={36}
                  tickLine={false}
                  axisLine={false}
                  label={{ value: "Z", angle: -90, position: "insideLeft", fill: "rgba(250,250,247,0.28)", fontSize: 9 }}
                />
                <Tooltip content={<CvdZTooltip />} />
                <Legend
                  wrapperStyle={{ fontSize: 10, paddingTop: 8 }}
                  formatter={(value) => <span style={{ color: "rgba(250,250,247,0.55)" }}>{value}</span>}
                />
                <ReferenceLine y={0} stroke="rgba(255,255,255,0.15)" strokeDasharray="4 4" />
                <Line
                  type="monotone"
                  dataKey="zLarge"
                  name="Large Z"
                  stroke="#d4af5e"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="zRetail"
                  name="Retail Z"
                  stroke="rgba(250,250,247,0.45)"
                  strokeWidth={1.6}
                  dot={false}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="spread"
                  name="Spread (Z)"
                  stroke="rgba(96,165,250,0.75)"
                  strokeWidth={1}
                  strokeDasharray="4 3"
                  dot={false}
                  isAnimationActive={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          <InsightStrip momentum={momentum} trajectory={trajectory} acceleration={acceleration} />
        </>
      )}

      {hasSplit && chartData.length === 0 && (
        <div style={{ padding: "0 18px 20px", fontSize: 11, color: "rgba(250,250,247,0.45)" }}>Not enough bars to compute Z-scores.</div>
      )}

      <div style={{ height: 10 }} />
    </div>
  );
}
