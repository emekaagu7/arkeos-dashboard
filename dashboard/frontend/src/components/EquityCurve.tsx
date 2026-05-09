import { useMemo } from "react";
import type { ReactNode } from "react";
import {
  ComposedChart,
  Area,
  Scatter,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { PortfolioPayload } from "../types/portfolio";

/* ── Types ──────────────────────────────────────────────────────────── */
type EqPoint = {
  ts:          string;  // formatted "HH:MM"
  tsRaw:       string;  // original ISO for sorting
  equity:      number;
  drawdownPct: number;  // pct from running peak
};

type TradeScatter = {
  ts:    string;
  equity: number;
  win:   boolean;
};

type Props = {
  portfolio: PortfolioPayload | null;
  loading?:  boolean;
  error?:    string | null;
};

/* ── LTTB downsampling (Largest Triangle Three Buckets) ─────────────── */
function lttb(data: EqPoint[], threshold: number): EqPoint[] {
  const n = data.length;
  if (n <= threshold) return data;

  const sampled: EqPoint[] = [data[0]];
  const bucketSize = (n - 2) / (threshold - 2);
  let a = 0;

  for (let i = 0; i < threshold - 2; i++) {
    const bStart = Math.floor((i + 1) * bucketSize) + 1;
    const bEnd   = Math.min(Math.floor((i + 2) * bucketSize) + 1, n - 1);

    // Average of next bucket
    let avgX = 0, avgY = 0;
    for (let j = bStart; j < bEnd; j++) { avgX += j; avgY += data[j].equity; }
    const count = bEnd - bStart;
    avgX /= count; avgY /= count;

    // Find point in current bucket with max triangle area
    const cStart = Math.floor(i * bucketSize) + 1;
    const cEnd   = Math.min(bStart, n - 1);
    let maxArea = -1, nextA = cStart;

    for (let j = cStart; j < cEnd; j++) {
      const area = Math.abs(
        (a - avgX) * (data[j].equity - data[a].equity) -
        (a - j)   * (avgY - data[a].equity)
      ) * 0.5;
      if (area > maxArea) { maxArea = area; nextA = j; }
    }

    sampled.push(data[nextA]);
    a = nextA;
  }

  sampled.push(data[n - 1]);
  return sampled;
}

function fmtTime(v: string): string {
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return v;
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}

/* ── Custom scatter dot ─────────────────────────────────────────────── */
function TradeDot(props: { cx?: number; cy?: number; payload?: TradeScatter }) {
  const { cx = 0, cy = 0, payload } = props;
  const color = payload?.win ? "#d4af5e" : "#f87171";
  return <circle cx={cx} cy={cy} r={4} fill={color} stroke={color} strokeWidth={1} fillOpacity={0.85} />;
}

/* ── Component ──────────────────────────────────────────────────────── */
export function EquityCurve({ portfolio, loading = false, error = null }: Props) {
  /* Derived data */
  const { curveData, tradeScatter, startEq, currentEq, pnl, maxDd, sharpe } = useMemo(() => {
    if (!portfolio) return { curveData: [], tradeScatter: [], startEq: 0, currentEq: 0, pnl: 0, maxDd: 0, sharpe: 0 };

    const rawCurve = portfolio.equity_curve ?? [];

    /* Build drawdown-annotated series */
    let runningPeak = rawCurve[0]?.equity ?? 0;
    const annotated: EqPoint[] = rawCurve.map((pt) => {
      runningPeak = Math.max(runningPeak, pt.equity);
      const dd = runningPeak > 0 ? ((runningPeak - pt.equity) / runningPeak) * 100 : 0;
      return { ts: fmtTime(pt.timestamp), tsRaw: pt.timestamp, equity: pt.equity, drawdownPct: dd };
    });

    /* Downsample for render perf */
    const sampled = lttb(annotated, 600);

    /* Build trade scatter points — match exit_time to nearest curve ts */
    const trades = portfolio.trades ?? [];
    const scatter: TradeScatter[] = trades
      .map((t) => {
        const exitIso = t.exit_time ?? t.entry_time;
        if (!exitIso) return null;
        const exitMs = new Date(exitIso).getTime();
        let best: EqPoint | null = null;
        let bestDist = Infinity;
        for (const pt of annotated) {
          const dist = Math.abs(new Date(pt.tsRaw).getTime() - exitMs);
          if (dist < bestDist) { bestDist = dist; best = pt; }
        }
        if (!best) return null;
        return { ts: best.ts, equity: best.equity, win: (t.roe_usd ?? 0) >= 0 };
      })
      .filter((x): x is TradeScatter => x !== null);

    const startEq   = rawCurve[0]?.equity ?? 0;
    const currentEq = portfolio.equity ?? 0;
    const pnl       = portfolio.pnl_usd ?? 0;
    const maxDd     = portfolio.max_dd_usd ?? 0;
    const sharpe    = portfolio.sharpe_ratio ?? 0;

    return { curveData: sampled, tradeScatter: scatter, startEq, currentEq, pnl, maxDd, sharpe };
  }, [portfolio]);

  const pnlColor = pnl >= 0 ? "#d4af5e" : "#f87171";

  /* ── Empty states ─────────────────────────────────────────────────── */
  if (error) {
    return (
      <PanelWrap>
        <div style={{ color: "#f87171", fontSize: 12, textAlign: "center", padding: "60px 0" }}>{error}</div>
      </PanelWrap>
    );
  }

  if (!portfolio) {
    return (
      <PanelWrap>
        <div style={{ color: "var(--t-ink-mute)", fontSize: 12, textAlign: "center", padding: "60px 0" }}>
          {loading ? "Loading portfolio…" : "No portfolio data available."}
        </div>
      </PanelWrap>
    );
  }

  /* ── Main render ──────────────────────────────────────────────────── */
  return (
    <PanelWrap>
      {/* Header */}
      <div
        className="dash-equity-head"
        style={{
          display:        "flex",
          justifyContent: "space-between",
          alignItems:     "flex-start",
          margin:         "-12px -14px 14px -14px",
          padding:        "12px 14px",
          flexShrink:     0,
        }}
      >
        <div>
          <div style={{ fontSize: 12, fontWeight: 700, color: "var(--t-ink)", letterSpacing: "0.02em" }}>
            Portfolio Equity
          </div>
          <div style={{ display: "flex", gap: 12, marginTop: 3 }}>
            <KpiChip label="Start" val={`$${startEq.toFixed(0)}`} />
            <KpiChip label="Trades" val={String(portfolio.total_trades ?? 0)} />
            <KpiChip label="WR" val={`${(portfolio.win_rate ?? 0).toFixed(0)}%`} clr={((portfolio.win_rate ?? 0) >= 50) ? "#d4af5e" : "#f87171"} />
            <KpiChip label="Sharpe" val={sharpe.toFixed(2)} />
          </div>
        </div>
        <div style={{ textAlign: "right" }}>
          <div style={{ fontSize: 20, fontWeight: 700, color: "var(--t-ink)", fontFamily: "var(--t-font-mono)" }}>
            ${currentEq.toFixed(2)}
          </div>
          <div style={{ fontSize: 11, fontWeight: 600, color: pnlColor, marginTop: 2, fontFamily: "var(--t-font-mono)" }}>
            {pnl >= 0 ? "+" : ""}{pnl.toFixed(2)} USD
          </div>
          {maxDd < 0 && (
            <div style={{ fontSize: 10, color: "var(--t-ink-mute)", marginTop: 1 }}>
              Max DD: ${Math.abs(maxDd).toFixed(2)}
            </div>
          )}
        </div>
      </div>

      {/* Chart */}
      <div style={{ flex: 1, minHeight: 0, minWidth: 0 }}>
        {curveData.length === 0 ? (
          <div style={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--t-ink-mute)", fontSize: 11 }}>
            No curve data yet
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={curveData}
              margin={{ top: 6, right: 10, bottom: 0, left: -8 }}
            >
              <defs>
                <linearGradient id="eqGradV2" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%"  stopColor="#d4af5e" stopOpacity={0.20} />
                  <stop offset="95%" stopColor="#d4af5e" stopOpacity={0.01} />
                </linearGradient>
                <linearGradient id="ddGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%"  stopColor="#f87171" stopOpacity={0.18} />
                  <stop offset="100%" stopColor="#f87171" stopOpacity={0.03} />
                </linearGradient>
              </defs>

              <CartesianGrid stroke="rgba(255,255,255,0.04)" strokeDasharray="3 3" vertical={false} />

              <XAxis
                dataKey="ts"
                tick={{ fill: "rgba(250,250,247,0.48)", fontSize: 9, fontFamily: "JetBrains Mono, monospace" }}
                minTickGap={50}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                domain={["auto", "auto"]}
                tick={{ fill: "rgba(250,250,247,0.48)", fontSize: 9, fontFamily: "JetBrains Mono, monospace" }}
                width={52}
                tickFormatter={(v: number) => `$${v.toFixed(0)}`}
                axisLine={false}
                tickLine={false}
              />

              <Tooltip
                contentStyle={{
                  background:   "var(--t-surface-2, #1a1a1a)",
                  border:       "1px solid rgba(255,255,255,0.1)",
                  borderRadius: 8,
                  color:        "rgba(250,250,247,0.9)",
                  fontSize:     11,
                  fontFamily:   "JetBrains Mono, monospace",
                }}
                formatter={(v: unknown, name: string): [ReactNode, string] => {
                  if (name === "equity") return [typeof v === "number" ? `$${v.toFixed(2)}` : String(v), "Equity"];
                  if (name === "drawdownPct") return [typeof v === "number" ? `${v.toFixed(2)}%` : "—", "Drawdown"];
                  return [String(v), name];
                }}
              />

              {/* Start line */}
              <ReferenceLine y={startEq} stroke="rgba(255,255,255,0.12)" strokeDasharray="4 4" strokeWidth={1} />

              {/* Equity area */}
              <Area
                type="monotone"
                dataKey="equity"
                stroke="#d4af5e"
                strokeWidth={2}
                fill="url(#eqGradV2)"
                dot={false}
                isAnimationActive={false}
              />

              {/* Drawdown overlay — shown as inverted from peak */}
              <Area
                type="monotone"
                dataKey="drawdownPct"
                yAxisId="dd"
                stroke="rgba(248,113,113,0.0)"
                fill="url(#ddGrad)"
                dot={false}
                isAnimationActive={false}
              />

              {/* Hidden DD axis */}
              <YAxis yAxisId="dd" hide domain={[0, "auto"]} orientation="right" />

              {/* Trade scatter dots */}
              {tradeScatter.length > 0 && (
                <Scatter
                  data={tradeScatter}
                  shape={(props: { cx?: number; cy?: number; payload?: TradeScatter }) => (
                    <TradeDot {...props} />
                  )}
                  isAnimationActive={false}
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Per-symbol strip */}
      {portfolio.by_symbol && Object.keys(portfolio.by_symbol).length > 0 && (
        <div
          style={{
            display:       "flex",
            gap:           8,
            marginTop:     12,
            paddingTop:    12,
            borderTop:     "1px solid rgba(255,255,255,0.07)",
            flexShrink:    0,
            flexWrap:      "wrap",
          }}
        >
          {Object.entries(portfolio.by_symbol).sort(([a], [b]) => a.localeCompare(b)).map(([sym, m]) => (
            <SymbolChip key={sym} sym={sym} pnl={m.pnl_usd ?? 0} wr={m.win_rate ?? 0} trades={m.trades ?? 0} />
          ))}
        </div>
      )}
    </PanelWrap>
  );
}

/* ── Sub-components ─────────────────────────────────────────────────── */
function PanelWrap({ children }: { children: ReactNode }) {
  return (
    <div
      className="t-panel"
      style={{ padding: "12px 14px", display: "flex", flexDirection: "column", height: "100%", minHeight: 0 }}
    >
      {children}
    </div>
  );
}

function KpiChip({ label, val, clr = "rgba(250,250,247,0.45)" }: { label: string; val: string; clr?: string }) {
  return (
    <span style={{ fontSize: 9, display: "flex", flexDirection: "column", gap: 1 }}>
      <span style={{ color: "rgba(250,250,247,0.28)", textTransform: "uppercase", letterSpacing: "0.08em" }}>{label}</span>
      <span style={{ color: clr, fontFamily: "JetBrains Mono, monospace", fontWeight: 600 }}>{val}</span>
    </span>
  );
}

function SymbolChip({ sym, pnl, wr, trades }: { sym: string; pnl: number; wr: number; trades: number }) {
  const color = pnl >= 0 ? "#d4af5e" : "#f87171";
  return (
    <div
      style={{
        display:      "flex",
        alignItems:   "center",
        gap:          8,
        padding:      "5px 10px",
        borderRadius: 6,
        background:   "rgba(255,255,255,0.03)",
        border:       "1px solid rgba(255,255,255,0.07)",
        fontSize:     10,
      }}
    >
      <span style={{ fontWeight: 700, color: "rgba(250,250,247,0.7)", letterSpacing: "0.03em" }}>
        {sym.replace("USDT", "")}
      </span>
      <span style={{ color: "rgba(250,250,247,0.28)" }}>{trades}T</span>
      <span style={{ color: wr >= 50 ? "#d4af5e" : "#f87171" }}>{wr.toFixed(0)}%</span>
      <span style={{ color, fontFamily: "JetBrains Mono, monospace" }}>
        {pnl >= 0 ? "+" : ""}{pnl.toFixed(2)}
      </span>
    </div>
  );
}
