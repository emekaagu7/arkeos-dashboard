/**
 * LSRatioPanel — Institutional overview strip
 *
 * Panels (left → right):
 *  1. Global L/S ratio + bar
 *  2. Top Traders L/S ratio + bar
 *  3. Smart Money Divergence gauge (SVG needle)
 *  4. Liquidation Gravity force bar (upward vs downward pull)
 *  5. OI context (level + trend + in-play count)
 *  6. Whale Score + Flow Verdict (from orderflow data)
 */
import type { OrderflowData } from "../../hooks/useFundamentals";

/* ═══════════════════════════════════════════════════════════════════
   TYPES
   ═══════════════════════════════════════════════════════════════════ */
type LSData = {
  global_long_ratio:   number | null;
  global_short_ratio:  number | null;
  top_long_ratio:      number | null;
  top_short_ratio:     number | null;
  ls_divergence:       number | null;
  oi_trend:            string | null;
  oi_usd_B:            number | null;
  heat_density:        number | null;
  in_play_count:       number | null;
  net_pull_usd:        number | null;
  upward_pull_usd:     number | null;
  downward_pull_usd:   number | null;
  forced_liq_long?:    number | null;
  forced_liq_short?:   number | null;
} | null;

type Props = {
  data:          LSData;
  orderflowData?: OrderflowData | null;
};

/* ═══════════════════════════════════════════════════════════════════
   HELPERS
   ═══════════════════════════════════════════════════════════════════ */
function asPct(v: number | null, fallback = 0): number {
  return Math.round(Math.min(100, (v ?? fallback) * 100));
}

function fmtForce(v: number): string {
  const a = Math.abs(v);
  if (a >= 1e9) return `${(v / 1e9).toFixed(1)}B`;
  if (a >= 1e6) return `${(v / 1e6).toFixed(0)}M`;
  if (a >= 1e3) return `${(v / 1e3).toFixed(0)}K`;
  return v.toFixed(0);
}

/* ── shared label style ── */
const LABEL: React.CSSProperties = {
  fontSize:      9,
  fontWeight:    700,
  letterSpacing: "0.12em",
  textTransform: "uppercase",
  color:         "rgba(250,250,247,0.55)",
  marginBottom:  5,
};

/* ── shared panel cell ── */
const CELL: React.CSSProperties = {
  flex:           "1 1 0",
  padding:        "14px 22px",
  display:        "flex",
  flexDirection:  "column",
  justifyContent: "center",
  gap:            0,
  borderRight:    "1px solid rgba(255,255,255,0.07)",
};

/* ═══════════════════════════════════════════════════════════════════
   RATIO BAR
   ═══════════════════════════════════════════════════════════════════ */
function RatioBar({ longPct, shortPct }: { longPct: number; shortPct: number }) {
  return (
    <div style={{ height: 5, borderRadius: 3, overflow: "hidden", background: "rgba(255,255,255,0.08)", display: "flex", marginTop: 7 }}>
      <div style={{
        width:      `${longPct}%`,
        background: "linear-gradient(90deg, #15803d 0%, #4ade80 100%)",
        transition: "width 0.4s cubic-bezier(0.25,0.46,0.45,0.94)",
      }} />
      <div style={{
        width:      `${shortPct}%`,
        background: "linear-gradient(90deg, #dc2626 0%, #f87171 100%)",
        marginLeft: "auto",
        transition: "width 0.4s cubic-bezier(0.25,0.46,0.45,0.94)",
      }} />
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════
   SMART MONEY DIVERGENCE GAUGE  (SVG needle dial)
   ═══════════════════════════════════════════════════════════════════ */
function DivergenceGauge({ topLong, globalLong, lsDivergence }: {
  topLong:      number | null;
  globalLong:   number | null;
  lsDivergence: number | null;
}) {
  const rawDiv = (topLong != null && globalLong != null)
    ? topLong - globalLong
    : (lsDivergence ?? 0);

  const normalised = Math.max(-1, Math.min(1, rawDiv / 0.12));
  const angle      = normalised * 82;

  const color = rawDiv > 0.015 ? "#4ade80" : rawDiv < -0.015 ? "#f87171" : "#6b7280";
  const label = rawDiv > 0.05  ? "INST LONG"
              : rawDiv < -0.05 ? "INST SHORT"
              : rawDiv > 0.015 ? "SLIGHT LONG"
              : rawDiv < -0.015 ? "SLIGHT SHORT"
              : "NEUTRAL";

  const RAD  = (angle * Math.PI) / 180;
  const CX   = 52; const CY = 50; const R = 34;
  const tipX = CX + Math.sin(RAD) * R;
  const tipY = CY - Math.cos(RAD) * R;

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 0 }}>
      <div style={LABEL}>Smart Money Bias</div>
      <svg width={104} height={58} viewBox="0 0 104 58" style={{ overflow: "visible" }}>
        <path d="M 10 50 A 42 42 0 0 1 94 50" fill="none" stroke="rgba(255,255,255,0.10)" strokeWidth={6} strokeLinecap="round" />
        <path d="M 10 50 A 42 42 0 0 1 52 8"  fill="none" stroke="rgba(248,113,113,0.30)" strokeWidth={4} strokeLinecap="round" />
        <path d="M 52 8  A 42 42 0 0 1 94 50" fill="none" stroke="rgba(74,222,128,0.30)"  strokeWidth={4} strokeLinecap="round" />
        <line x1={52} y1={50} x2={52} y2={10} stroke="rgba(255,255,255,0.12)" strokeWidth={1} />
        <line x1={CX} y1={CY} x2={tipX + 0.8} y2={tipY + 0.8} stroke="rgba(0,0,0,0.6)" strokeWidth={2.5} strokeLinecap="round" />
        <line x1={CX} y1={CY} x2={tipX} y2={tipY} stroke={color} strokeWidth={2.2} strokeLinecap="round" />
        <circle cx={CX} cy={CY} r={3.5} fill={color} />
        <circle cx={CX} cy={CY} r={1.5} fill="#0a0a0a" />
      </svg>
      <div style={{ fontSize: 9, fontWeight: 700, color, letterSpacing: "0.07em", marginTop: 2 }}>{label}</div>
      <div style={{ fontSize: 12, fontWeight: 800, color, fontFamily: "monospace", marginTop: 1 }}>
        {rawDiv >= 0 ? "+" : ""}{(rawDiv * 100).toFixed(1)}%
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════
   GRAVITATIONAL PULL FORCE BAR
   ═══════════════════════════════════════════════════════════════════ */
function GravityBar({ upward, downward, net }: {
  upward:   number | null;
  downward: number | null;
  net:      number | null;
}) {
  const u     = Math.abs(upward  ?? 0);
  const d     = Math.abs(downward ?? 0);
  const total = u + d;
  if (total < 1) return null;

  const uPct = (u / total) * 100;
  const dPct = (d / total) * 100;
  const n    = net ?? 0;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 0, minWidth: 170 }}>
      <div style={LABEL}>Liq. Gravity</div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, fontWeight: 700, marginBottom: 6 }}>
        <span style={{ color: "#4ade80" }}>↑ {fmtForce(u)}</span>
        <span style={{ color: "#f87171" }}>↓ {fmtForce(d)}</span>
      </div>
      <div style={{ height: 5, borderRadius: 3, overflow: "hidden", background: "rgba(255,255,255,0.08)", display: "flex" }}>
        <div style={{ width: `${uPct}%`, background: "linear-gradient(90deg, #15803d, #4ade80)" }} />
        <div style={{ width: `${dPct}%`, background: "linear-gradient(90deg, #dc2626, #f87171)", marginLeft: "auto" }} />
      </div>
      <div style={{ fontSize: 11, fontWeight: 800, textAlign: "center", marginTop: 5, color: n >= 0 ? "#4ade80" : "#f87171", fontFamily: "monospace" }}>
        NET {n >= 0 ? "+" : ""}{fmtForce(n)}
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════
   MAIN COMPONENT
   ═══════════════════════════════════════════════════════════════════ */
export function LSRatioPanel({ data }: Props) {
  if (!data) {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: "18px 24px" }}>
        <span style={{ color: "rgba(250,250,247,0.38)", fontSize: 12 }}>L/S data loading…</span>
      </div>
    );
  }

  const gL = data.global_long_ratio  ?? 0;
  const gS = data.global_short_ratio ?? 0;
  const tL = data.top_long_ratio     ?? 0;
  const tS = data.top_short_ratio    ?? 0;

  const u     = Math.abs(data.upward_pull_usd  ?? 0);
  const d     = Math.abs(data.downward_pull_usd ?? 0);
  const hasGravity = u + d > 1;


  return (
    <div style={{
      display:    "flex",
      alignItems: "stretch",
      flexWrap:   "wrap",
      minHeight:  90,
    }}>

      {/* ── 1. Global L/S ── */}
      <div style={{ ...CELL, flex: "1 1 160px" }}>
        <div style={LABEL}>Global L/S</div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <span style={{ color: "#4ade80", fontSize: 18, fontWeight: 800 }}>{asPct(data.global_long_ratio)}%</span>
          <span style={{ color: "rgba(250,250,247,0.30)", fontSize: 10 }}>vs</span>
          <span style={{ color: "#f87171", fontSize: 18, fontWeight: 800 }}>{asPct(data.global_short_ratio)}%</span>
        </div>
        <RatioBar longPct={asPct(gL)} shortPct={asPct(gS)} />
      </div>

      {/* ── 2. Top Traders ── */}
      <div style={{ ...CELL, flex: "1 1 160px" }}>
        <div style={LABEL}>Top Traders</div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <span style={{ color: "#4ade80", fontSize: 18, fontWeight: 800 }}>{asPct(data.top_long_ratio)}%</span>
          <span style={{ color: "rgba(250,250,247,0.30)", fontSize: 10 }}>vs</span>
          <span style={{ color: "#f87171", fontSize: 18, fontWeight: 800 }}>{asPct(data.top_short_ratio)}%</span>
        </div>
        <RatioBar longPct={asPct(tL)} shortPct={asPct(tS)} />
      </div>

      {/* ── 3. Smart Money Divergence gauge ── */}
      <div style={{ ...CELL, flex: "0 0 auto", alignItems: "center", justifyContent: "center", padding: "10px 22px" }}>
        <DivergenceGauge
          topLong={data.top_long_ratio}
          globalLong={data.global_long_ratio}
          lsDivergence={data.ls_divergence}
        />
      </div>

      {/* ── 4. Gravitational Pull ── */}
      {hasGravity && (
        <div style={{ ...CELL, flex: "1 1 170px", alignItems: "center", justifyContent: "center", borderRight: "none" }}>
          <GravityBar
            upward={data.upward_pull_usd}
            downward={data.downward_pull_usd}
            net={data.net_pull_usd}
          />
        </div>
      )}



    </div>
  );
}
