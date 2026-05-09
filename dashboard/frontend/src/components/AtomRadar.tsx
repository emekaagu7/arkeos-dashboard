import {
  Radar,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import type { StateCardPayload } from "../types/snapshot";

/* ── Axis definitions — 7 atom scores ─────────────────────────── */
const AXES: Array<{ key: string; label: string }> = [
  { key: "atom_hmm_display",    label: "HMM"    },
  { key: "atom_rv_display",     label: "RV"     },
  { key: "atom_vp_display",     label: "VP"     },
  { key: "atom_vp_ext_display", label: "VP Ext" },
  { key: "atom_liq_display",    label: "Liq"    },
  { key: "atom_css_display",    label: "CSS"    },
  { key: "atom_mow_display",    label: "MOW"    },
];

type Props = {
  stateCard: StateCardPayload | null | undefined;
};

export function AtomRadar({ stateCard }: Props) {
  const snapshot = stateCard?.atom_snapshot ?? {};

  const radarData = AXES.map(({ key, label }) => ({
    axis: label,
    value: snapshot[key] ?? 0,
    raw:   snapshot[key],
  }));

  const allNull = AXES.every(({ key }) => snapshot[key] == null);

  return (
    <div className="t-panel t-panel--gold-lip" style={{ padding: "12px 14px" }}>
      {/* Header */}
      <div className="dash-atom-head" style={{ margin: "-12px -14px 8px -14px", padding: "10px 14px" }}>
        <span className="dash-atom-title">Atom Radar</span>
        <span
          style={{
            fontFamily: "var(--t-font-mono)",
            fontSize: 9,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            color: "var(--t-ink-mute)",
          }}
        >
          7 · Live scores
        </span>
      </div>

      {allNull ? (
        <div
          style={{
            height: 220,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "var(--t-ink-mute)",
            fontSize: 11,
            fontFamily: "var(--t-font-mono)",
          }}
        >
          Waiting for atom data…
        </div>
      ) : (
        <div style={{ height: 220 }}>
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart data={radarData} margin={{ top: 10, right: 22, bottom: 10, left: 22 }}>
              <defs>
                <radialGradient id="radarFill" cx="50%" cy="50%" r="50%">
                  <stop offset="0%"   stopColor="#d4af5e" stopOpacity={0.22} />
                  <stop offset="100%" stopColor="#d4af5e" stopOpacity={0.06} />
                </radialGradient>
              </defs>

              <PolarGrid
                gridType="polygon"
                stroke="rgba(255,255,255,0.08)"
                strokeWidth={1}
              />

              <PolarAngleAxis
                dataKey="axis"
                tick={{
                  fill:       "rgba(250,250,247,0.45)",
                  fontSize:   10,
                  fontFamily: "JetBrains Mono, monospace",
                }}
              />

              <Radar
                dataKey="value"
                stroke="#d4af5e"
                strokeWidth={1.5}
                fill="url(#radarFill)"
                dot={false}
                isAnimationActive
                animationDuration={400}
                animationEasing="ease-out"
              />

              <Tooltip
                contentStyle={{
                  background:   "var(--t-surface-2, #1a1a1a)",
                  border:       "1px solid rgba(212,175,94,0.3)",
                  borderRadius: 6,
                  color:        "rgba(250,250,247,0.9)",
                  fontSize:     11,
                  fontFamily:   "JetBrains Mono, monospace",
                }}
                formatter={(_value: unknown, _: string, entry: { payload?: { axis?: string; raw?: number | null } }) => {
                  const raw = entry?.payload?.raw;
                  const display = raw != null ? raw.toFixed(1) : "—";
                  return [display, entry?.payload?.axis ?? ""];
                }}
                labelFormatter={() => "Atom score"}
              />
            </RadarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Score strip below chart */}
      {!allNull && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(7, 1fr)",
            gap: 4,
            marginTop: 10,
            paddingTop: 10,
            borderTop: "1px solid rgba(255,255,255,0.08)",
          }}
        >
          {AXES.map(({ key, label }) => {
            const val = snapshot[key];
            const color = val == null ? "var(--t-ink-mute)"
              : val >= 65  ? "#d4af5e"
              : val >= 40  ? "rgba(250,250,247,0.6)"
              : "#f87171";
            return (
              <div key={key} style={{ textAlign: "center" }}>
                <div style={{ fontSize: 8, color: "var(--t-ink-mute)", letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: 2 }}>
                  {label}
                </div>
                <div style={{ fontSize: 11, fontWeight: 600, fontFamily: "var(--t-font-mono)", color }}>
                  {val != null ? val.toFixed(0) : "—"}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
