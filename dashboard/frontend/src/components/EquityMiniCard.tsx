import type { ReactNode } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { PortfolioPayload } from "../types/portfolio";

type Props = {
  portfolio: PortfolioPayload | null;
  loading?: boolean;
  error?: string | null;
};

export function EquityMiniCard({ portfolio, loading = false, error = null }: Props) {
  if (error) {
    return (
      <Wrap>
        <div style={{ color: "#f85149", fontSize: 12, textAlign: "center", padding: "40px 0" }}>
          {error}
        </div>
      </Wrap>
    );
  }

  if (!portfolio) {
    return (
      <Wrap>
        <div style={{ color: "#484f58", fontSize: 12, textAlign: "center", padding: "40px 0" }}>
          {loading ? "Loading portfolio…" : "No portfolio data (metrics files missing or empty)."}
        </div>
      </Wrap>
    );
  }

  const curve      = portfolio.equity_curve ?? [];
  const startEq    = curve.length > 0 ? curve[0].equity : portfolio.equity ?? 6000;
  const currentEq  = portfolio.equity ?? 0;
  const pnl        = portfolio.pnl_usd ?? 0;
  const pnlColor   = pnl >= 0 ? "#d4af5e" : "#f87171";

  const chartData = curve.map((pt, i) => ({
    idx: i,
    ts: fmtTime(pt.timestamp),
    equity: pt.equity,
  }));

  // Attach win/loss dots from trades
  const tradeDots = (portfolio.trades ?? []).map((t) => {
    const ts   = t.exit_time ?? t.entry_time;
    const win  = (t.roe_usd ?? 0) >= 0;
    return { ts: ts ? fmtTime(ts) : null, win };
  });

  // Per-symbol mini cards
  const bySymbol = portfolio.by_symbol ?? {};
  const symbols  = Object.keys(bySymbol).sort();

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {/* ── Master equity curve ─────────────────────────────────── */}
      <Wrap>
        <div
          className="dash-equity-head"
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            margin: "-12px -14px 10px -14px",
            padding: "10px 12px",
            flexShrink: 0,
          }}
        >
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: "#e6edf3" }}>Portfolio Equity</div>
            <div style={{ fontSize: 10, color: "#6e7681", marginTop: 1 }}>
              {curve.length} points · start ${startEq.toFixed(2)}
            </div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontSize: 18, fontWeight: 700, color: "#e6edf3" }}>
              ${currentEq.toFixed(2)}
            </div>
            <div style={{ fontSize: 11, fontWeight: 600, color: pnlColor }}>
              {pnl >= 0 ? "+" : ""}{pnl.toFixed(2)} USD
            </div>
          </div>
        </div>

        <div style={{ flex: 1, minHeight: 0 }}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 4, right: 4, bottom: 0, left: -10 }}>
              <defs>
                <linearGradient id="eqGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%"  stopColor="#d4af5e" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="#d4af5e" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="#1e2532" strokeDasharray="3 3" />
              <XAxis dataKey="ts" tick={{ fill: "#6e7681", fontSize: 9 }} minTickGap={40} />
              <YAxis
                domain={["auto", "auto"]}
                tick={{ fill: "#6e7681", fontSize: 9 }}
                width={52}
                tickFormatter={(v: number) => `$${v.toFixed(0)}`}
              />
              <Tooltip
                contentStyle={{
                  background: "#0d1117",
                  border: "1px solid #2d333b",
                  borderRadius: 6,
                  color: "#e6edf3",
                  fontSize: 11,
                }}
                formatter={(v: unknown): [ReactNode, string] =>
                  typeof v === "number" && Number.isFinite(v)
                    ? [`$${v.toFixed(2)}`, "Equity"]
                    : [String(v), "Equity"]
                }
              />
              <ReferenceLine
                y={startEq}
                stroke="#374151"
                strokeDasharray="4 4"
                strokeWidth={1}
              />
              <Area
                type="monotone"
                dataKey="equity"
                stroke="#d4af5e"
                strokeWidth={2}
                fill="url(#eqGrad)"
                dot={false}
                isAnimationActive={false}
              />
              {/* Win/loss dots */}
              {tradeDots.map((dot, i) =>
                dot.ts ? (
                  <ReferenceLine
                    key={`dot-${i}`}
                    x={dot.ts}
                    stroke={dot.win ? "#d4af5e" : "#f87171"}
                    strokeWidth={2}
                    strokeOpacity={0.7}
                  />
                ) : null
              )}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Wrap>

      {/* ── Per-symbol mini cards ────────────────────────────────── */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: `repeat(${Math.max(symbols.length, 2)}, 1fr)`,
          gap: 8,
        }}
      >
        {symbols.map((sym) => {
          const m   = bySymbol[sym];
          const p   = m.pnl_usd ?? 0;
          const wr  = m.win_rate ?? 0;
          const pc  = p >= 0 ? "#4ade80" : "#f87171";
          return (
            <div
              key={sym}
              style={{
                background: "linear-gradient(168deg, rgba(255, 255, 255, 0.02) 0%, rgba(255, 255, 255, 0.01) 100%)",
                border: "1px solid rgba(255, 255, 255, 0.08)",
                borderRadius: 8,
                padding: "10px 12px",
                boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.04)"
              }}
            >
              <div style={{ fontSize: 10, fontWeight: 700, color: "#e6edf3", marginBottom: 6, letterSpacing: "0.04em" }}>
                {sym.replace("USDT", "")}
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 4 }}>
                <MiniStat label="Trades" val={String(m.trades ?? 0)} />
                <MiniStat label="WR"     val={`${wr.toFixed(0)}%`}   clr={wr >= 50 ? "#d4af5e" : "#f87171"} />
                <MiniStat label="PnL"    val={`${p >= 0 ? "+" : ""}${p.toFixed(2)}`} clr={pc} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ── Sub-components ─────────────────────────────────────────────── */
function Wrap({ children }: { children: ReactNode }) {
  return (
    <div className="dash-panel-terminal dash-equity-wrap" style={{ padding: "12px 14px", display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
      {children}
    </div>
  );
}

function MiniStat({ label, val, clr = "#e6edf3" }: { label: string; val: string; clr?: string }) {
  return (
    <div style={{ textAlign: "center" }}>
      <div style={{ fontSize: 8, color: "#78716c", textTransform: "uppercase", letterSpacing: "0.06em" }}>{label}</div>
      <div style={{ fontSize: 11, fontWeight: 700, color: clr }}>{val}</div>
    </div>
  );
}

function fmtTime(v: string): string {
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return v;
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}