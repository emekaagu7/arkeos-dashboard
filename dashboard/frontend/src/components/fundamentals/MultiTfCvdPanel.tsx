/**
 * MultiTfCvdPanel — Multi-timeframe large-print CVD pressure
 *
 * ① TF tiles — CVD, buy/sell split, imbalance per window (5m→4h)
 * ② One-liners — what this block is for (no duplicate verdict UI)
 */
import type { TfPressure, TfPressureBucket } from "../../hooks/useFundamentals";

function fmtUsd(v: number): string {
  const a = Math.abs(v);
  const s = v < 0 ? "-" : "";
  if (a >= 1e9) return `${s}$${(a / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `${s}$${(a / 1e6).toFixed(1)}M`;
  if (a >= 1e3) return `${s}$${(a / 1e3).toFixed(0)}K`;
  return `${s}$${a.toFixed(0)}`;
}
function fmtPct(v: number): string {
  return `${v >= 0 ? "+" : ""}${(v * 100).toFixed(1)}%`;
}
function imbalanceColor(imb: number): string {
  if (imb > 0.15) return "#4ade80";
  if (imb > 0.04) return "#86efac";
  if (imb < -0.15) return "#f87171";
  if (imb < -0.04) return "#fca5a5";
  return "rgba(250,250,247,0.45)";
}
function cvdColor(v: number): string {
  return v > 0 ? "#4ade80" : v < 0 ? "#f87171" : "rgba(250,250,247,0.45)";
}

const TFS = ["5m", "15m", "30m", "1h", "4h"] as const;
type TfKey = (typeof TFS)[number];

const EXPLAIN_LINES: string[] = [
  "Each tile is large-print flow in that timeframe: CVD = net buy minus sell in USD for big tickets only.",
  "Short TFs react first; long TFs show whether the same lean persists — use the row to see noise vs conviction.",
  "Imbalance is buy share minus sell share in the window; extreme green/red means one side dominated prints.",
  "When CVD and imbalance line up from fast to slow bars, tape pressure is coherent; disagreement flags chop or handoff.",
  "This is multi-window pressure on the same symbol, not the institutional-vs-retail split (see CVD Flow tab for that).",
];

function TfTile({ tf, bucket }: { tf: TfKey; bucket: TfPressureBucket }) {
  const imb = bucket.imbalance ?? 0;
  const cvd = bucket.cvd_usd ?? 0;
  const total = bucket.total_volume_usd ?? 0;
  const buyPct = total > 0 ? bucket.buy_volume_usd / total : 0.5;

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 8,
        padding: "12px 14px",
        background: "rgba(255,255,255,0.025)",
        border: "1px solid rgba(255,255,255,0.07)",
        borderRadius: 10,
        flex: "1 1 0",
        minWidth: 100,
      }}
    >
      <div style={{ fontSize: 9, fontWeight: 800, letterSpacing: "0.10em", color: "rgba(250,250,247,0.45)" }}>
        {tf.toUpperCase()}
      </div>

      <div>
        <div style={{ fontSize: 9, color: "rgba(250,250,247,0.35)", marginBottom: 2 }}>CVD</div>
        <div style={{ fontSize: 15, fontWeight: 800, fontFamily: "monospace", color: cvdColor(cvd) }}>{fmtUsd(cvd)}</div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 8, color: "rgba(250,250,247,0.35)" }}>
          <span>BUY</span>
          <span>SELL</span>
        </div>
        <div style={{ height: 5, borderRadius: 3, background: "rgba(255,255,255,0.08)", overflow: "hidden" }}>
          <div
            style={{
              height: "100%",
              width: `${buyPct * 100}%`,
              background: imb > 0 ? "#4ade80" : "#f87171",
              borderRadius: 3,
            }}
          />
        </div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontSize: 8,
            fontFamily: "monospace",
            color: "rgba(250,250,247,0.45)",
          }}
        >
          <span style={{ color: "#86efac" }}>{fmtUsd(bucket.buy_volume_usd)}</span>
          <span style={{ color: "#fca5a5" }}>{fmtUsd(bucket.sell_volume_usd)}</span>
        </div>
      </div>

      <div
        style={{
          alignSelf: "flex-start",
          fontSize: 9,
          fontWeight: 800,
          letterSpacing: "0.05em",
          color: imbalanceColor(imb),
          background:
            imb > 0 ? "rgba(74,222,128,0.10)" : imb < 0 ? "rgba(248,113,113,0.10)" : "rgba(255,255,255,0.05)",
          border: `1px solid ${
            imb > 0 ? "rgba(74,222,128,0.25)" : imb < 0 ? "rgba(248,113,113,0.25)" : "rgba(255,255,255,0.10)"
          }`,
          borderRadius: 4,
          padding: "2px 7px",
        }}
      >
        {fmtPct(imb)} imb
      </div>
    </div>
  );
}

function ExplainBlock() {
  return (
    <div
      style={{
        padding: "12px 16px",
        background: "rgba(255,255,255,0.02)",
        border: "1px solid rgba(255,255,255,0.07)",
        borderRadius: 10,
      }}
    >
      <div
        style={{
          fontSize: 9,
          fontWeight: 700,
          letterSpacing: "0.10em",
          color: "rgba(250,250,247,0.42)",
          marginBottom: 10,
        }}
      >
        HOW TO READ THIS
      </div>
      <ul
        style={{
          margin: 0,
          paddingLeft: 18,
          display: "flex",
          flexDirection: "column",
          gap: 8,
          fontSize: 10,
          lineHeight: 1.55,
          color: "rgba(250,250,247,0.52)",
        }}
      >
        {EXPLAIN_LINES.map((line, i) => (
          <li key={i} style={{ paddingRight: 4 }}>
            {line}
          </li>
        ))}
      </ul>
    </div>
  );
}

type Props = {
  tfPressure: TfPressure | null | undefined;
};

export function MultiTfCvdPanel({ tfPressure }: Props) {
  const activeTfs = TFS.filter((tf) => tfPressure?.[tf] != null);

  if (!activeTfs.length) {
    return (
      <div
        style={{
          padding: "20px 24px",
          color: "rgba(250,250,247,0.35)",
          fontSize: 12,
          background: "rgba(255,255,255,0.02)",
          border: "1px solid rgba(255,255,255,0.06)",
          borderRadius: 10,
          textAlign: "center",
        }}
      >
        No multi-TF CVD data available
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10, paddingTop: 4 }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: "rgba(250,250,247,0.80)", letterSpacing: "-0.01em" }}>
          Multi-Timeframe CVD Pressure
        </div>
        <div style={{ fontSize: 9, color: "rgba(250,250,247,0.35)" }}>
          Large-print tape, same symbol, five windows — compare who is leaning where
        </div>
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {activeTfs.map((tf) => (
          <TfTile key={tf} tf={tf} bucket={tfPressure![tf] as TfPressureBucket} />
        ))}
      </div>

      <ExplainBlock />
    </div>
  );
}
