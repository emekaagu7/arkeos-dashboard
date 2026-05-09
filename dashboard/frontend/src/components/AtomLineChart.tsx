import type { ReactNode } from "react";
import { memo, useState, useEffect, useMemo } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { AtomMode, AtomPanelGroup, StateCardPayload } from "../types/snapshot";
import { crosshairBus, type CrosshairMoveEvent } from "../lib/events";

/** Legend + tooltip labels (dataKey stays snake_case for series binding). */
const ATOM_SERIES_LABEL: Record<string, string> = {
  atom_hmm: "Atom HMM",
  atom_rv: "Atom RV",
  atom_vp: "Atom Vol Profile",
  atom_liq: "Atom Liq",
  atom_css: "Atom CSS",
  atom_mow: "Atom MW",
} as const satisfies Record<string, string>;

function atomSeriesLabel(dataKey: string): string {
  return ATOM_SERIES_LABEL[dataKey] ?? dataKey.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

/* ── Per-panel config ───────────────────────────────────────────── */
type PanelCfg = {
  bullThresh: number;
  bearThresh: number;
  stepAtom?: string;    // atom key to render as step line
  invertZone: boolean;  // true = Structural Pressure (high = danger)
  ewmSmooth?: number;   // EWM span applied to display values (undefined = raw)
  skipSmooth?: string[]; // atom keys to exclude from smoothing (e.g. step atoms)
};

const PANEL_CFG: Record<string, PanelCfg> = {
  // Energy: fixed domain 0–100, no smoothing — HMM step line + RV are already good
  "Energy":              { bullThresh: 65, bearThresh: 35, stepAtom: "atom_hmm", invertZone: false },
  // Structural Pressure: dynamic domain + EWM(5) ≈ 75 min momentum view
  "Structural Pressure": { bullThresh: 65, bearThresh: 35, invertZone: true,  ewmSmooth: 5 },
  // Confirmation: dynamic domain + EWM(5) ≈ 75 min trend confirmation
  "Confirmation":        { bullThresh: 62, bearThresh: 38, invertZone: false, ewmSmooth: 5 },
};

const ATOM_VISIBLE_POINTS = 250;

/* ── Line styles ────────────────────────────────────────────────── */
const LINE_CFG: Record<string, { color: string; width: number; dash?: string }> = {
  atom_hmm:    { color: "#60a5fa", width: 2.5 },
  atom_rv:     { color: "#9ca3af", width: 2 },
  atom_vp:     { color: "#a78bfa", width: 2.5 }, // Thicker, no dash, primary positioning line
  atom_liq:    { color: "#f87171", width: 2.5 },
  atom_css:    { color: "#d4af5e", width: 1.8, dash: "5 3" },
  atom_mow:    { color: "#fb923c", width: 2.5 },
};

/* ── Badge colour maps ──────────────────────────────────────────── */
const REGIME_CLR: Record<string, string> = {
  TRENDING: "#d4af5e", RANGING: "#f87171", TRANSITIONAL: "#fb923c",
};
const VOL_CLR: Record<string, string> = {
  EXPANDING: "#d4af5e", STABLE: "#9aa4b2", COMPRESSED: "#fbbf24",
};
const OI_CLR: Record<string, string> = {
  STRONG_BUILD: "#f87171", BUILDING: "#fb923c",
  STRONG_UNWIND: "#d4af5e", UNWINDING: "#d6b878",
  MIXED: "#9aa4b2", UNKNOWN: "#6e7681",
};
const BIAS_CLR: Record<string, string> = {
  BULLISH: "#d4af5e", NEUTRAL: "#9aa4b2", BEARISH: "#f87171",
};
const COMP_CLR: Record<string, string> = {
  BUILDING: "#d4af5e", FLAT: "#9aa4b2", FADING: "#f87171",
};

function humanizeToken(v: string): string {
  const upper = v.trim().toUpperCase();
  if (!upper) return "—";
  if (upper.includes("PMM")) return "PMM";
  const normalized = upper
    .replace(/[_\-]+/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
  return normalized
    .replace(/\bHmm\b/g, "HMM")
    .replace(/\bRoe\b/g, "ROE")
    .replace(/\bVp\b/g, "VP")
    .replace(/\bVa\b/g, "VA")
    .replace(/\bCss\b/g, "CSS")
    .replace(/\bMow\b/g, "MOW")
    .replace(/\bRv\b/g, "RV");
}

/* ── Merge series ───────────────────────────────────────────────── */
function merge(panel: AtomPanelGroup, mode: AtomMode) {
  const sel  = panel[mode];
  const keys = Object.keys(sel);
  const map  = new Map<string, Record<string, string | number | null>>();
  keys.forEach((k) => {
    sel[k].forEach((pt) => {
      if (!map.has(pt.timestamp)) map.set(pt.timestamp, { timestamp: pt.timestamp });
      map.get(pt.timestamp)![k] = pt.display_value;
    });
  });
  return Array.from(map.values()).sort((a, b) =>
    String(a.timestamp).localeCompare(String(b.timestamp))
  );
}

/* ── EWM display smoothing ──────────────────────────────────────────
   Applies exponential weighted smoothing (like pandas ewm) to the
   display values of each atom series before rendering. This removes
   per-bar tick noise so you read the directional flow/momentum of the
   score rather than every raw 5m fluctuation.
   span=5 on 15m-aligned data ≈ 75 min half-life — reads like an EMA.
   skipKeys: atom keys to exclude (e.g. atom_hmm which is a step line).
── */
type DataRow = Record<string, string | number | null>;

function applyEwm(
  data: DataRow[],
  keys: string[],
  span: number,
  skipKeys: string[] = [],
): DataRow[] {
  const alpha = 2 / (span + 1);
  // Track running EMA value per key
  const ema: Record<string, number | null> = {};
  keys.forEach((k) => { ema[k] = null; });

  return data.map((row) => {
    const smoothed: DataRow = { ...row };
    keys.forEach((k) => {
      if (skipKeys.includes(k)) return;
      const v = typeof row[k] === "number" ? (row[k] as number) : null;
      if (v !== null) {
        ema[k] = ema[k] === null ? v : alpha * v + (1 - alpha) * ema[k]!;
        smoothed[k] = Math.round(ema[k]! * 10) / 10; // keep 1dp
      }
    });
    return smoothed;
  });
}

function trimLeadingEmptyRows(data: DataRow[], keys: string[]): DataRow[] {
  const firstIdx = data.findIndex((row) =>
    keys.some((k) => typeof row[k] === "number" && Number.isFinite(row[k] as number))
  );
  if (firstIdx <= 0) return data;
  return data.slice(firstIdx);
}

/* ── MOW zero-cross events ──────────────────────────────────────── */
type Cross = { timestamp: string; up: boolean };

function detectCrosses(panel: AtomPanelGroup, mode: AtomMode): Cross[] {
  const series = panel[mode]["atom_mow"];
  if (!series || series.length < 2) return [];
  const out: Cross[] = [];
  for (let i = 1; i < series.length; i++) {
    const prev = series[i - 1].display_value;
    const curr = series[i].display_value;
    if (prev == null || curr == null) continue;
    if (prev <= 50 && curr > 50) out.push({ timestamp: series[i].timestamp, up: true });
    if (prev >= 50 && curr < 50) out.push({ timestamp: series[i].timestamp, up: false });
  }
  return out;
}

/* ── Zone fill rendered as a custom SVG layer inside Recharts ────── */
function ZoneFill({
  yAxisMap,
  bullThresh,
  bearThresh,
  invertZone,
}: {
  yAxisMap?: Record<string, { scale?: (v: number) => number }>;
  bullThresh: number;
  bearThresh: number;
  invertZone: boolean;
}) {
  const yScale = yAxisMap ? (Object.values(yAxisMap)[0] as { scale?: (v: number) => number }).scale : undefined;
  if (!yScale) return null;

  const y100   = yScale(100);
  const yBull  = yScale(bullThresh);
  const yBear  = yScale(bearThresh);
  const y0     = yScale(0);

  const topFill    = invertZone ? "rgba(248,113,113,0.08)" : "rgba(212,175,94,0.08)";
  const bottomFill = invertZone ? "rgba(212,175,94,0.06)"  : "rgba(248,113,113,0.07)";

  return (
    <g>
      <rect x={0} y={y100} width="100%" height={yBull - y100} fill={topFill} />
      <rect x={0} y={yBear} width="100%" height={y0   - yBear} fill={bottomFill} />
    </g>
  );
}

/* ── Props ──────────────────────────────────────────────────────── */
type Props = {
  title: string;
  panel: AtomPanelGroup;
  atomMode: AtomMode;
  stateCard?: StateCardPayload | null;
};

/* ── Component ──────────────────────────────────────────────────── */
function AtomLineChartImpl({ title, panel, atomMode, stateCard }: Props) {
  const cfg  = PANEL_CFG[title] ?? PANEL_CFG["Energy"];
  const keys = useMemo(() => Object.keys(panel[atomMode]), [panel, atomMode]);

  // Merge raw series then optionally apply EWM smoothing for flow readability.
  // Energy stays raw (HMM step-line + RV are already directionally clean).
  // Structural Pressure + Confirmation get EWM(5) so you read the trend, not the tick.
  const rawData = useMemo(() => merge(panel, atomMode), [panel, atomMode]);
  const data = useMemo(
    () =>
      cfg.ewmSmooth
        ? applyEwm(rawData, keys, cfg.ewmSmooth, cfg.skipSmooth ?? (cfg.stepAtom ? [cfg.stepAtom] : []))
        : rawData,
    [cfg, rawData, keys]
  );
  const chartData = useMemo(() => trimLeadingEmptyRows(data, keys), [data, keys]);
  const visibleData = useMemo(() => chartData.slice(-ATOM_VISIBLE_POINTS), [chartData]);
  const crosses = useMemo(
    () => detectCrosses(panel, atomMode).slice(-ATOM_VISIBLE_POINTS),
    [panel, atomMode]
  );

  const [hoverUnix, setHoverUnix] = useState<number | null>(null);

  useEffect(() => {
    const handler = (e: Event) => {
      const customEvent = e as CrosshairMoveEvent;
      const detail = customEvent.detail;
      if (typeof detail === "number") {
        setHoverUnix(detail);
      } else if (typeof detail === "string") {
        const parsed = Math.floor(new Date(detail).getTime() / 1000);
        setHoverUnix(Number.isFinite(parsed) ? parsed : null);
      } else {
        setHoverUnix(null);
      }
    };
    crosshairBus.addEventListener("crosshair:move", handler);
    return () => crosshairBus.removeEventListener("crosshair:move", handler);
  }, []);

  const syncedTimestamp = useMemo(() => {
    if (hoverUnix == null) return null;
    const closest = hoverUnix * 1000;
    let bestDist = Infinity;
    let matched: string | null = null;
    for (const d of visibleData) {
      const ms = new Date(String(d.timestamp)).getTime();
      const dist = Math.abs(ms - closest);
      if (dist < bestDist && dist < 16 * 60 * 1000) {
        bestDist = dist;
        matched = String(d.timestamp);
      }
    }
    return matched;
  }, [hoverUnix, visibleData]);

  const isEnergy  = title === "Energy";
  const isPress   = title === "Structural Pressure";
  const isConfirm = title === "Confirmation";

  function fmtTick(v: string) {
    const d = new Date(v);
    return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
  }

  return (
    <div
      className="dash-panel-terminal dash-atom-card"
      style={{
        padding: "12px 14px",
        display: "flex",
        flexDirection: "column",
        flex: 1,
        height: "100%",
        minHeight: 190,
      }}
    >
      {/* Header */}
      <div
        className="dash-atom-head"
        style={{
          position: "relative",
          display: "flex",
          justifyContent: "flex-end",
          alignItems: "center",
          gap: 8,
          flexShrink: 0,
          padding: "10px 12px",
          margin: "-12px -14px 8px -14px",
        }}
      >
        {/* Perfectly centered title */}
        <span
          className="dash-atom-title"
          style={{
            position: "absolute",
            left: "50%",
            transform: "translateX(-50%)",
            whiteSpace: "nowrap",
          }}
        >
          {title}
        </span>

        {/* Right-aligned badges container */}
        <div style={{ display: "flex", gap: 5, flexWrap: "wrap", justifyContent: "flex-end", position: "relative", zIndex: 1 }}>
          {/* Energy badges */}
          {isEnergy && stateCard?.hmm_regime && (
            <Badge v={humanizeToken(stateCard.hmm_regime)} clr={REGIME_CLR[stateCard.hmm_regime] ?? "#9aa4b2"} />
          )}
          {isEnergy && stateCard?.vol_state && (
            <Badge v={humanizeToken(stateCard.vol_state)} clr={VOL_CLR[stateCard.vol_state] ?? "#9aa4b2"} />
          )}
          {/* Structural Pressure badges */}
          {isPress && stateCard?.liq_oi_trend && (
            <Badge v={humanizeToken(stateCard.liq_oi_trend)} clr={OI_CLR[stateCard.liq_oi_trend] ?? "#9aa4b2"} />
          )}
          {isPress && stateCard?.vp_context && (
            <Badge v={humanizeToken(stateCard.vp_context)} clr="#6e7681" />
          )}
          {/* Confirmation badges */}
          {isConfirm && stateCard?.comp_regime && (
            <Badge v={humanizeToken(stateCard.comp_regime)} clr={COMP_CLR[stateCard.comp_regime] ?? "#9aa4b2"} />
          )}
          {isConfirm && stateCard?.mo_bias && (
            <Badge v={humanizeToken(stateCard.mo_bias)} clr={BIAS_CLR[stateCard.mo_bias] ?? "#9aa4b2"} />
          )}
        </div>
      </div>

      {/* Chart */}
      <div style={{ flex: 1, minHeight: 0 }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={visibleData} margin={{ top: 2, right: 6, bottom: 0, left: -14 }}>
            {/* Zone fill */}
            <ZoneFill
              bullThresh={cfg.bullThresh}
              bearThresh={cfg.bearThresh}
              invertZone={cfg.invertZone}
            />

            <CartesianGrid stroke="rgba(255,255,255,0.08)" strokeDasharray="3 3" />

            <XAxis
              dataKey="timestamp"
              tick={{ fill: "rgba(250,250,247,0.52)", fontSize: 9 }}
              tickFormatter={fmtTick}
              minTickGap={36}
            />
            <YAxis
              domain={isEnergy ? [0, 100] : [
                (dataMin: number) => Math.floor(Math.max(0, dataMin - 7)),
                (dataMax: number) => Math.ceil(Math.min(100, dataMax + 7))
              ]}
              ticks={isEnergy ? [0, 25, 50, 75, 100] : undefined}
              tick={{ fill: "rgba(250,250,247,0.52)", fontSize: 9 }}
              width={26}
              tickFormatter={(v: number) => v.toFixed(0)}
            />

            <Tooltip
              contentStyle={{
                background: "linear-gradient(165deg, #1e1e1e 0%, #121212 100%)",
                border: "1px solid rgba(255,255,255,0.16)",
                borderRadius: 8,
                color: "rgba(250,250,247,0.92)",
                fontSize: 11,
                boxShadow: "0 8px 24px rgba(0,0,0,0.45)",
              }}
              labelFormatter={fmtTick}
              formatter={(v: unknown, name: string): [ReactNode, string] => [
                typeof v === "number" ? v.toFixed(1) : "—",
                atomSeriesLabel(name),
              ]}
            />
            <Legend
              verticalAlign="bottom"
              height={28}
              wrapperStyle={{ paddingTop: 6 }}
            />

            {/* Mid-line */}
            <ReferenceLine y={50} stroke="rgba(255,255,255,0.3)" strokeDasharray="4 3" strokeWidth={1} />

            {/* Zone threshold lines */}
            <ReferenceLine
              y={cfg.bullThresh}
              stroke={cfg.invertZone ? "#f87171" : "#d4af5e"}
              strokeDasharray="2 5"
              strokeWidth={1}
              strokeOpacity={0.4}
            />
            <ReferenceLine
              y={cfg.bearThresh}
              stroke={cfg.invertZone ? "#d4af5e" : "#f87171"}
              strokeDasharray="2 5"
              strokeWidth={1}
              strokeOpacity={0.4}
            />

            {/* MOW zero-cross markers */}
            {crosses.map((c, i) => (
              <ReferenceLine
                key={`x${i}`}
                x={c.timestamp}
                stroke={c.up ? "#d4af5e66" : "#f8717166"}
                strokeWidth={1}
                strokeDasharray="3 4"
              />
            ))}

            {/* Hover sync line */}
            {syncedTimestamp && (
              <ReferenceLine
                x={syncedTimestamp}
                stroke="#e5e7eb"
                strokeOpacity={0.65}
                strokeWidth={1}
                strokeDasharray="4 4"
              />
            )}

            {/* Data lines */}
            {keys.map((key) => {
              const lc   = LINE_CFG[key] ?? { color: "#94a3b8", width: 1.5 };
              const step = key === cfg.stepAtom ? "stepAfter" : "monotone";
              return (
                <Line
                  key={key}
                  type={step}
                  dataKey={key}
                  name={atomSeriesLabel(key)}
                  stroke={lc.color}
                  strokeWidth={lc.width}
                  strokeDasharray={lc.dash}
                  dot={false}
                  isAnimationActive={false}
                  connectNulls
                />
              );
            })}
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Cluster distances — Structural Pressure only */}
      {isPress &&
        (stateCard?.nearest_short_dist_pct != null ||
          stateCard?.nearest_long_dist_pct != null) && (
          <div
            style={{
              display: "flex",
              gap: 16,
              marginTop: 6,
              paddingTop: 6,
              borderTop: "1px solid #21262d",
              flexShrink: 0,
            }}
          >
            <Cluster label="▲ Short cluster" val={stateCard.nearest_short_dist_pct} clr="#f87171" />
            <Cluster label="▼ Long cluster"  val={stateCard.nearest_long_dist_pct}  clr="#d4af5e" />
          </div>
        )}
    </div>
  );
}

export const AtomLineChart = memo(AtomLineChartImpl);

/* ── Sub-components ─────────────────────────────────────────────── */
function Badge({ v, clr }: { v: string; clr: string }) {
  return (
    <span
      style={{
        fontSize: 9,
        fontWeight: 700,
        padding: "2px 6px",
        borderRadius: 8,
        background: `${clr}18`,
        border: `1px solid ${clr}40`,
        color: clr,
        letterSpacing: "0.04em",
        whiteSpace: "nowrap",
      }}
    >
      {v}
    </span>
  );
}

function Cluster({
  label,
  val,
  clr,
}: {
  label: string;
  val: number | null | undefined;
  clr: string;
}) {
  return (
    <div>
      <div style={{ fontSize: 9, color: "#6e7681" }}>{label}</div>
      <div style={{ fontSize: 12, fontWeight: 700, color: clr }}>
        {val != null ? `${val.toFixed(3)}%` : "—"}
      </div>
    </div>
  );
}