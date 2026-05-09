import { useMemo, useState } from "react";
import type { PortfolioTrade } from "../types/portfolio";

type Props = {
  trades: PortfolioTrade[];
};

export function TradesTable({ trades }: Props) {
  const [collapsed, setCollapsed] = useState(false);

  const sorted = useMemo(() => [...trades].reverse(), [trades]);

  if (!trades.length) {
    return (
      <div className="t-panel" style={{ padding: "12px 14px" }}>
        <div className="dash-trades-head" style={{ margin: "-12px -14px 0 -14px", padding: "10px 14px" }}>
          <span>Trade Log</span>
          <span style={{ fontSize: 10, color: "var(--t-ink-mute)", fontFamily: "var(--t-font-mono)" }}>0 trades</span>
        </div>
        <div style={{ padding: "24px 0", textAlign: "center", color: "var(--t-ink-mute)", fontSize: 11 }}>
          No trades recorded yet.
        </div>
      </div>
    );
  }

  return (
    <div className="t-panel" style={{ padding: 0, overflow: "hidden" }}>
      {/* Header — dark strip with collapse toggle */}
      <div
        className="dash-trades-head"
        style={{
          display:        "flex",
          justifyContent: "space-between",
          alignItems:     "center",
          padding:        "10px 14px",
          cursor:         "pointer",
          userSelect:     "none",
        }}
        onClick={() => setCollapsed((c) => !c)}
        role="button"
        aria-expanded={!collapsed}
      >
        <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.02em" }}>
          Trade Log
        </span>
        <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ fontSize: 10, fontFamily: "var(--t-font-mono)", color: "var(--t-ink-mute)" }}>
            {trades.length} trades
          </span>
          <span style={{ fontSize: 9, color: "var(--t-ink-mute)", lineHeight: 1 }}>
            {collapsed ? "▲" : "▼"}
          </span>
        </span>
      </div>

      {!collapsed && (
        <div className="dash-trades-scroll">
          <table style={{ width: "100%", fontSize: 11, borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid rgba(255,255,255,0.10)" }}>
                <Th>Symbol</Th>
                <Th>Side</Th>
                <Th>Entry Time</Th>
                <Th>Entry</Th>
                <Th>Exit</Th>
                <Th>Reason</Th>
                <Th>SL</Th>
                <Th>TP</Th>
                <Th>Bars</Th>
                <Th>ROE USD</Th>
                <Th>ROE %</Th>
                <Th>Grade</Th>
                <Th>EMA Quality</Th>
                <Th>Session</Th>
                <Th>Regime</Th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((t, idx) => {
                const win   = (t.roe_usd ?? 0) >= 0;
                const rowBg = win ? "rgba(255,255,255,0.012)" : "rgba(248,113,113,0.035)";
                const roeCl = win ? "#d4af5e" : "#f87171";
                /* Stable key: combine entry_time + symbol + idx as fallback */
                const rowKey = `${t.symbol ?? ""}-${t.entry_time ?? ""}-${idx}`;
                return (
                  <tr
                    key={rowKey}
                    className="dash-table-row"
                    style={{ background: rowBg, borderBottom: "1px solid rgba(255,255,255,0.06)" }}
                  >
                    <Td bold>{t.symbol ?? "—"}</Td>
                    <Td color={t.side?.toLowerCase() === "long" ? "#d4af5e" : "#f87171"}>
                      {t.side ?? "—"}
                    </Td>
                    <Td>{fmtTs(t.entry_time)}</Td>
                    <Td>{fmt(t.entry_price)}</Td>
                    <Td>{fmt(t.exit_price)}</Td>
                    <Td color="rgba(250,250,247,0.45)">{fmtExitReason(t.exit_reason)}</Td>
                    <Td>{fmt(t.sl)}</Td>
                    <Td>{fmt(t.tp)}</Td>
                    <Td>{t.bars_held ?? "—"}</Td>
                    <Td color={roeCl} bold>{fmtSigned(t.roe_usd)}</Td>
                    <Td color={roeCl}>{fmtSigned(t.roe_pct, true)}</Td>
                    <Td color="#fbbf24">{fmtLabel(t.confluence_grade)}</Td>
                    <Td color={emaQualityColor(t.ema_quality)}>{fmtLabel(t.ema_quality)}</Td>
                    <Td color="rgba(250,250,247,0.72)">{fmtSession(t.trading_session, t.entry_time)}</Td>
                    <Td color="rgba(250,250,247,0.45)">{fmtLabel(t.regime)}</Td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ── Sub-components ─────────────────────────────────────────────── */
function Th({ children }: { children: React.ReactNode }) {
  return (
    <th
      style={{
        padding: "8px 10px",
        color: "rgba(250,250,247,0.68)",
        fontWeight: 600,
        textAlign: "left",
        whiteSpace: "nowrap",
        textTransform: "uppercase",
        fontSize: 9,
        letterSpacing: "0.06em",
      }}
    >
      {children}
    </th>
  );
}

function Td({
  children,
  color = "rgba(250,250,247,0.90)",
  bold = false,
  colSpan,
}: {
  children: React.ReactNode;
  color?: string;
  bold?: boolean;
  colSpan?: number;
}) {
  return (
    <td
      colSpan={colSpan}
      style={{
        padding: "7px 10px",
        color,
        fontWeight: bold ? 700 : 400,
        whiteSpace: "nowrap",
        fontFamily: "var(--t-font-mono)",
        letterSpacing: "-0.01em",
      }}
    >
      {children}
    </td>
  );
}

/* ── Formatters ─────────────────────────────────────────────────── */
function fmt(v: number | null | undefined, dec = 2): string {
  if (v == null) return "—";
  return v.toFixed(dec);
}

function fmtSigned(v: number | null | undefined, pct = false): string {
  if (v == null) return "—";
  const sign = v > 0 ? "+" : "";
  return pct ? `${sign}${v.toFixed(2)}%` : `${sign}${v.toFixed(2)}`;
}

function fmtTs(v: string | null): string {
  if (!v) return "—";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return v;
  return d.toISOString().slice(0, 16).replace("T", " ");
}

function fmtExitReason(v: string | null): string {
  if (!v) return "—";
  const upper = v.trim().toUpperCase();
  if (upper.startsWith("TP_ROE_FULL") || upper.startsWith("TP_ROE") || upper === "TP") return "TP";
  if (upper.includes("PMM")) return "PMM";
  return fmtLabel(v);
}

function fmtLabel(v: string | null): string {
  if (!v) return "—";
  const upper = v.trim().toUpperCase();
  if (upper.includes("PMM")) return "PMM";
  return upper
    .replace(/[_\-]+/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .replace(/\bHmm\b/g, "HMM")
    .replace(/\bRoe\b/g, "ROE")
    .replace(/\bVp\b/g, "VP")
    .replace(/\bVa\b/g, "VA")
    .replace(/\bCss\b/g, "CSS")
    .replace(/\bMow\b/g, "MOW")
    .replace(/\bRv\b/g, "RV");
}

/** EMA quality bucket coloring (matches shadow review buckets). */
function emaQualityColor(v: string | null): string {
  const k = (v ?? "").trim().toUpperCase().replace(/\s+/g, "_");
  if (k === "HIGH") return "#86efac";
  if (k === "MID_HIGH") return "#fde047";
  if (k === "MID_LOW") return "#fdba74";
  if (k === "LOW") return "#f87171";
  return "rgba(250,250,247,0.55)";
}

function fmtSession(v: string | null, entryTime: string | null): string {
  const key = (v ?? "").trim().toUpperCase();
  if (key === "NY" || key === "NEW YORK") return "New York";
  if (key === "LONDON") return "London";
  if (key === "ASIAN" || key === "ASIA") return "Asian";
  if (key) return fmtLabel(v);

  // Fallback for older backend payloads that do not yet include trading_session
  if (!entryTime) return "—";
  const d = new Date(entryTime);
  if (Number.isNaN(d.getTime())) return "—";
  const h = d.getUTCHours();
  if (h >= 13 && h < 21) return "New York";
  if (h >= 7 && h < 13) return "London";
  return "Asian";
}