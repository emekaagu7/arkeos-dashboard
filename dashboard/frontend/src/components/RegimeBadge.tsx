import type { StateCardPayload } from "../types/snapshot";

type Props = {
  stateCard: StateCardPayload | null | undefined;
};

type BadgeDef = {
  label:   string;
  field:   keyof StateCardPayload;
  colorFn: (v: string) => string;
};

const BADGES: BadgeDef[] = [
  {
    label:   "HMM",
    field:   "hmm_regime",
    colorFn: (v) =>
      v.includes("TREND")  ? "#d4af5e"
      : v.includes("RANGE") ? "rgba(250,250,247,0.55)"
      : "rgba(250,250,247,0.35)",
  },
  {
    label:   "Vol",
    field:   "vol_state",
    colorFn: (v) =>
      v === "EXPANDING"   ? "#f87171"
      : v === "COMPRESSED" ? "#d4af5e"
      : "rgba(250,250,247,0.55)",
  },
  {
    label:   "VP",
    field:   "vp_context",
    colorFn: () => "rgba(250,250,247,0.55)",
  },
  {
    label:   "Bias",
    field:   "mo_bias",
    colorFn: (v) =>
      v.includes("BULL")  ? "#d4af5e"
      : v.includes("BEAR") ? "#f87171"
      : "rgba(250,250,247,0.40)",
  },
  {
    label:   "CSS",
    field:   "comp_regime",
    colorFn: () => "rgba(250,250,247,0.45)",
  },
  {
    label:   "VA Pos",
    field:   "va_position",
    colorFn: () => "rgba(250,250,247,0.45)",
  },
];

function humanizeToken(v: string): string {
  const upper = v.trim().toUpperCase();
  if (!upper) return "—";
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

export function RegimeBadge({ stateCard }: Props) {
  const card = stateCard;

  return (
    <div className="t-panel" style={{ padding: "10px 14px" }}>
      {/* Title row */}
      <div
        style={{
          fontSize:      9,
          fontFamily:    "var(--t-font-mono)",
          textTransform: "uppercase",
          letterSpacing: "0.12em",
          color:         "var(--t-ink-mute)",
          marginBottom:  10,
        }}
      >
        Market Regime
      </div>

      {/* Badge grid */}
      <div
        style={{
          display:               "grid",
          gridTemplateColumns:   "repeat(2, 1fr)",
          gap:                   "6px 10px",
        }}
      >
        {BADGES.map(({ label, field, colorFn }) => {
          const raw = card?.[field];
          const val = raw != null && typeof raw === "string" && raw.trim()
            ? raw
            : null;

          return (
            <div key={label} style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              <span
                style={{
                  fontSize:      8,
                  textTransform: "uppercase",
                  letterSpacing: "0.1em",
                  color:         "var(--t-ink-mute)",
                  fontFamily:    "var(--t-font-mono)",
                }}
              >
                {label}
              </span>
              <span
                style={{
                  fontSize:   10,
                  fontWeight: 600,
                  fontFamily: "var(--t-font-mono)",
                  color:      val ? colorFn(val) : "rgba(255,255,255,0.15)",
                  lineHeight: 1.2,
                  overflow:   "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
                title={val ?? "—"}
              >
                {val ? humanizeToken(val) : "—"}
              </span>
            </div>
          );
        })}
      </div>

      {/* Dist strip */}
      {card && (card.nearest_short_dist_pct != null || card.nearest_long_dist_pct != null) && (
        <div
          style={{
            display:       "flex",
            gap:           12,
            marginTop:     10,
            paddingTop:    10,
            borderTop:     "1px solid rgba(255,255,255,0.06)",
            fontSize:      9,
            fontFamily:    "var(--t-font-mono)",
          }}
        >
          <span style={{ color: "var(--t-ink-mute)" }}>
            ↑ L{" "}
            <span style={{ color: "#d4af5e" }}>
              {card.nearest_long_dist_pct != null
                ? `${Math.abs(card.nearest_long_dist_pct).toFixed(2)}%`
                : "—"}
            </span>
          </span>
          <span style={{ color: "var(--t-ink-mute)" }}>
            ↓ S{" "}
            <span style={{ color: "#f87171" }}>
              {card.nearest_short_dist_pct != null
                ? `${Math.abs(card.nearest_short_dist_pct).toFixed(2)}%`
                : "—"}
            </span>
          </span>
        </div>
      )}
    </div>
  );
}
