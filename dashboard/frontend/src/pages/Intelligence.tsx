import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, BrainCircuit } from "lucide-react";
import { fetchIntelligenceEvents, fetchIntelligenceSnapshot, getApiErrorMessage } from "../lib/api";
import type { IntelligenceEvent, IntelligenceHypothesis, IntelligenceSnapshot, SymbolIntelligenceSummary, TradeNarrative } from "../types/intelligence";
import { AskArkeosHelper } from "../components/AskArkeosHelper";
import { LandingNav } from "../components/LandingNav";
import "../styles/landing.css";
import "../styles/intelligence.css";

function fmtNum(v: unknown, digits = 2): string {
  const n = Number(v);
  if (!Number.isFinite(n)) return "-";
  return n.toFixed(digits);
}

function fmtPct(v: unknown, digits = 1): string {
  const n = Number(v);
  if (!Number.isFinite(n)) return "-";
  return `${n >= 0 ? "+" : ""}${n.toFixed(digits)}%`;
}

function shortTime(v?: string | null): string {
  if (!v) return "-";
  const t = Date.parse(v);
  if (!Number.isFinite(t)) return String(v);
  return new Date(t).toISOString().slice(0, 16).replace("T", " ");
}

function clsToken(value?: string | null): string {
  const v = String(value || "").toUpperCase();
  if (["OK", "STRONG", "INFO", "LONG", "SUPPORTIVE"].includes(v)) return "intel-token intel-token--good";
  if (["WARN", "WATCH", "FRAGILE", "MIXED"].some((x) => v.includes(x))) return "intel-token intel-token--watch";
  if (["FAIL", "DANGER", "HOSTILE", "WARNING", "SHORT"].some((x) => v.includes(x))) return "intel-token intel-token--bad";
  return "intel-token";
}

function severityClass(severity?: string): string {
  const s = String(severity || "").toUpperCase();
  if (s === "DANGER") return "intel-event intel-event--danger";
  if (s === "WARNING") return "intel-event intel-event--warning";
  if (s === "WATCH") return "intel-event intel-event--watch";
  return "intel-event";
}

function compactLabel(v?: string | null): string {
  const raw = String(v || "-").trim();
  if (!raw || raw === "-") return "-";

  const aliases: Record<string, string> = {
    ACCEL_BUY: "Accelerating Buy",
    ACCEL_SELL: "Accelerating Sell",
    ABOVE_POC: "Above POC",
    ABSORPTION_DANGER: "Absorption Danger",
    AT_POC: "At POC",
    BEAR_LEAN: "Bear Lean",
    BELOW_POC: "Below POC",
    BULL_STACK: "Bull Stack",
    CONSOLIDATION_LONG: "Consolidation Long",
    CONSOLIDATION_SHORT: "Consolidation Short",
    DENSE_BELOW: "Dense Below",
    FLOW_CONFLICT: "Flow Conflict",
    LOW_RV_CONTINUATION_RISK: "Low RV Continuation Risk",
    OI_NEUTRAL_VS_LONGS_UNWINDING: "OI Neutral, Longs Unwinding",
    VALUE_AREA: "Value Area",
  };

  return raw
    .split("|")
    .map((part) => {
      const key = part.trim().toUpperCase();
      if (aliases[key]) return aliases[key];
      return key
        .replace(/_/g, " ")
        .toLowerCase()
        .replace(/\b\w/g, (m) => m.toUpperCase());
    })
    .join(" / ");
}

function cleanText(v?: string | null): string {
  return String(v || "-")
    .replace(/_/g, " ")
    .replace(/\|/g, " / ")
    .replace(/\s+/g, " ")
    .trim();
}

function flowParts(v?: string | null): string[] {
  return String(v || "")
    .split("|")
    .map((x) => compactLabel(x))
    .filter((x) => x && x !== "-");
}

/** One-line scan: regime + flow (primary read). */
function symbolLeadLine(s: SymbolIntelligenceSummary): string {
  return `${s.symbol.replace("USDT", "")} is in ${compactLabel(s.context_regime)}. Flow: ${compactLabel(s.dashboard_flow_summary)}.`;
}

/** Structure + 4h path stats (secondary read). */
function symbolReadDetail(s: SymbolIntelligenceSummary): string {
  const path = s.context_path_4h || {};
  return [
    `Structure: ${compactLabel(s.deep_vp_context)}, ${compactLabel(s.deep_va_position)}, ${compactLabel(s.deep_ml_poc_position)}.`,
    `4h path: ${fmtPct(path.price_return_pct, 2)}, RV ${fmtNum(path.rv_first, 1)} -> ${fmtNum(path.rv_latest, 1)}, liq touches ${path.liq_touch_count ?? 0}.`,
  ].join(" ");
}

function directionTone(value?: string | null): "good" | "bad" | "watch" | undefined {
  const v = String(value || "").toUpperCase();
  if (v.includes("DANGER") || v.includes("SHORT") || v.includes("HOSTILE")) return "bad";
  if (v.includes("WARN") || v.includes("WATCH") || v.includes("MIXED") || v.includes("ABSORPTION")) return "watch";
  if (v.includes("LONG") || v.includes("OK") || v.includes("BULL")) return "good";
  return undefined;
}

function MetricCard({ label, value, tone }: { label: string; value: string; tone?: "good" | "bad" | "watch" }) {
  return (
    <div className={`intel-metric${tone ? ` intel-metric--${tone}` : ""}`}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function ErrorState({ message }: { message: string }) {
  return (
    <div className="intel-error">
      <AlertTriangle size={18} />
      <div>
        <strong>Intelligence read failed</strong>
        <span>{message}</span>
      </div>
    </div>
  );
}

function ExecutiveRead({ snapshot }: { snapshot: IntelligenceSnapshot }) {
  const s = snapshot.summary || {};
  const live = snapshot.live_portfolio_summary || {};
  const pnl = Number(live.closed_pnl_usd ?? s.closed_pnl_usd);
  const winRate = Number(live.closed_win_rate_pct ?? s.closed_win_rate_pct);
  const closedTrades = live.closed_trades ?? s.closed_trades;
  const openTrades = live.open_positions ?? s.open_positions;

  return (
    <section className="intel-hero">
      <div className="intel-hero-copy">
        <div className="intel-kicker">
          <BrainCircuit size={14} />
          Arkeos Intelligence
        </div>
        <h1 className="intel-hero-title">Analyst desk</h1>
        <p className="intel-hero-tagline">Ask the terminal what it sees.</p>
        <p className="intel-hero-body">
          Read-only context over live metrics, snapshot narratives, and evidence. No execution — PMM
          remains separate.
        </p>
      </div>

      <div className="intel-metric-grid">
        <MetricCard label="Closed Trades" value={String(closedTrades ?? "-")} />
        <MetricCard label="Win Rate" value={Number.isFinite(winRate) ? `${winRate.toFixed(1)}%` : "-"} tone={winRate >= 50 ? "good" : "bad"} />
        <MetricCard label="Closed PnL" value={Number.isFinite(pnl) ? `${pnl >= 0 ? "+" : ""}$${pnl.toFixed(2)}` : "-"} tone={pnl >= 0 ? "good" : "bad"} />
        <MetricCard label="Open Trades" value={String(openTrades ?? "-")} />
        <MetricCard label="Events" value={String(s.event_count ?? "-")} tone={(s.event_count ?? 0) > 0 ? "watch" : undefined} />
        <MetricCard label="Hypotheses" value={String(s.hypothesis_count ?? "-")} />
      </div>
    </section>
  );
}

function SymbolBoard({ symbols }: { symbols: SymbolIntelligenceSummary[] }) {
  if (!symbols.length) {
    return <div className="intel-empty">No symbol context available. Run the intelligence snapshot builder first.</div>;
  }

  return (
    <section className="intel-panel">
      <div className="intel-panel-head">
        <div>
          <span className="intel-kicker">Market State</span>
          <h2>Symbol State Board</h2>
          <p className="intel-panel-lead">
            What is each market doing right now — regime, flow chips, structure, and 4h path stats. Use
            this before drilling open trades.
          </p>
        </div>
        <span className="intel-subtle">{symbols.length} symbols</span>
      </div>
      <div className="intel-symbol-grid">
        {symbols.map((s) => {
          const path = s.context_path_4h || {};
          const flow = flowParts(s.dashboard_flow_summary);
          return (
            <article className="intel-symbol-card" key={s.symbol}>
              <div className="intel-card-top">
                <strong>{s.symbol.replace("USDT", "")}</strong>
                <span>{fmtNum(s.price_close, s.price_close && s.price_close < 10 ? 4 : 2)}</span>
              </div>
              <div className="intel-chip-row intel-chip-row--tight">
                <span className={clsToken(s.context_regime)}>{compactLabel(s.context_regime)}</span>
                <span className={clsToken(s.liq_zone_mode)}>{compactLabel(s.liq_zone_mode)}</span>
              </div>
              <p className="intel-symbol-lead">{symbolLeadLine(s)}</p>
              <p className="intel-symbol-detail">{symbolReadDetail(s)}</p>
              <div className="intel-flow-strip" aria-label={`${s.symbol} flow state`}>
                {flow.length ? flow.map((part) => <span key={part}>{part}</span>) : <span>No flow read</span>}
              </div>
              <div className="intel-state-grid">
                <div>
                  <span>Value Profile</span>
                  <strong>{compactLabel(s.deep_vp_context)}</strong>
                </div>
                <div>
                  <span>Location</span>
                  <strong>{compactLabel(s.deep_va_position)}</strong>
                </div>
                <div>
                  <span>POC</span>
                  <strong>{compactLabel(s.deep_ml_poc_position)}</strong>
                </div>
                <div>
                  <span>OI</span>
                  <strong>{compactLabel(s.oi_context_verdict)}</strong>
                </div>
              </div>
              <div className="intel-path-row">
                <span>4h {fmtPct(path.price_return_pct, 2)}</span>
                <span>RV {fmtNum(path.rv_first, 1)} {"->"} {fmtNum(path.rv_latest, 1)}</span>
                <span>Liq {path.liq_touch_count ?? 0}</span>
                <span>Prints {path.big_print_count ?? 0}</span>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function TradeHealth({ trades }: { trades: TradeNarrative[] }) {
  return (
    <section className="intel-panel">
      <div className="intel-panel-head">
        <div>
          <span className="intel-kicker">Active Positions</span>
          <h2>Trade Health Narratives</h2>
          <p className="intel-panel-lead">
            Open positions only — thesis vs current path. Labels and bias are research-facing, not PMM
            orders to exit or resize.
          </p>
        </div>
        <span className="intel-subtle">{trades.length} open narratives</span>
      </div>

      {!trades.length ? (
        <div className="intel-empty">No open trade narratives in the latest snapshot.</div>
      ) : (
        <div className="intel-trade-list">
          {trades.map((t) => (
            <article className="intel-trade-card" key={t.trade_key || `${t.symbol}-${t.side}`}>
              <div className="intel-card-top">
                <strong>{t.symbol.replace("USDT", "")} {compactLabel(t.side)}</strong>
                <span className={clsToken(t.health_label)}>{compactLabel(t.health_label)}</span>
              </div>
              <p className="intel-main-summary">{cleanText(t.summary)}</p>
              <div className="intel-metric-row">
                <MetricCard label="Current ROE" value={fmtPct(t.metrics?.current_roe_pct, 1)} tone={(t.metrics?.current_roe_pct ?? 0) >= 0 ? "good" : "bad"} />
                <MetricCard label="Max ROE" value={fmtPct(t.metrics?.max_roe_pct, 1)} />
                <MetricCard label="Giveback" value={fmtPct(t.metrics?.giveback_roe_pct, 1)} tone={(t.metrics?.giveback_roe_pct ?? 0) > 10 ? "watch" : undefined} />
                <MetricCard label="Action Bias" value={compactLabel(t.action_bias)} tone={directionTone(t.action_bias)} />
              </div>
              <div className="intel-trade-narratives">
                <div className="intel-narrative-block">
                  <span>Entry</span>
                  <p>{cleanText(t.pre_entry_narrative)}</p>
                </div>
                <div className="intel-narrative-block">
                  <span>Path</span>
                  <p>{cleanText(t.in_trade_narrative)}</p>
                </div>
              </div>
              {!!t.research_questions?.length && (
                <div className="intel-question-list">
                  {t.research_questions.map((q) => <span key={q}>{cleanText(q)}</span>)}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

const EVENTS_PREVIEW = 12;

function EventTimeline({ events, eventsSource }: { events: IntelligenceEvent[]; eventsSource: "api" | "snapshot" }) {
  const total = events.length;
  const shown = Math.min(EVENTS_PREVIEW, total);

  return (
    <section className="intel-panel">
      <div className="intel-panel-head">
        <div>
          <span className="intel-kicker">Evidence Trail</span>
          <h2>Intelligence Events</h2>
          <p className="intel-panel-lead">
            Timestamped changes — what shifted in context, severity-ordered in the feed below. v1 shows
            the {EVENTS_PREVIEW} most recent rows.
          </p>
        </div>
        <span className="intel-subtle">
          {total ? `${shown} of ${total} · ${eventsSource}` : "0 events"}
        </span>
      </div>
      {!events.length ? (
        <div className="intel-empty">No intelligence events found.</div>
      ) : (
        <div className="intel-event-list">
          {events.slice(0, EVENTS_PREVIEW).map((ev) => (
            <article className={severityClass(ev.severity)} key={ev.event_id || `${ev.timestamp_utc}-${ev.summary}`}>
              <div className="intel-event-top">
                <span className={clsToken(ev.severity)}>{compactLabel(ev.severity || "INFO")}</span>
                <strong>{compactLabel(ev.event_type)}</strong>
                <em>{ev.symbol?.replace("USDT", "") || "-"}</em>
              </div>
              <p>{cleanText(ev.summary)}</p>
              <div className="intel-event-foot">
                <span>{shortTime(ev.timestamp_utc)}</span>
                <span>{ev.research_tags?.slice(0, 3).map((x) => compactLabel(x)).join(" / ") || "No tags"}</span>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

function ResearchQueue({ hypotheses }: { hypotheses: IntelligenceHypothesis[] }) {
  return (
    <section className="intel-panel">
      <div className="intel-panel-head">
        <div>
          <span className="intel-kicker">Research Queue</span>
          <h2>Hypotheses</h2>
          <p className="intel-panel-lead">
            Patterns worth validating before any PMM change — evidence-linked statements and next
            checks, not production policy.
          </p>
        </div>
        <span className="intel-subtle">{hypotheses.length} open</span>
      </div>
      {!hypotheses.length ? (
        <div className="intel-empty">No active research hypotheses in the latest snapshot.</div>
      ) : (
        <div className="intel-hyp-list">
          {hypotheses.map((h) => {
            const stmt = cleanText(h.statement);
            const title =
              stmt && stmt !== "-"
                ? stmt.length > 96
                  ? `${stmt.slice(0, 96)}…`
                  : stmt
                : compactLabel(h.hypothesis_id || "Hypothesis");
            return (
            <article className="intel-hyp-card" key={h.hypothesis_id || h.statement}>
              <div className="intel-card-top intel-card-top--hyp">
                <strong className="intel-hyp-title">{title}</strong>
                <span className={clsToken(h.status)}>{compactLabel(h.status)}</span>
              </div>
              {h.hypothesis_id ? <div className="intel-hyp-id">{h.hypothesis_id}</div> : null}
              {stmt && stmt !== "-" && title !== stmt ? <p className="intel-hyp-full">{stmt}</p> : null}
              {h.pm_policy_candidate && (
                <div className="intel-narrative-block">
                  <span>Policy candidate</span>
                  <p>{cleanText(String(h.pm_policy_candidate.proposed_action || "Pending action definition."))}</p>
                </div>
              )}
              {!!h.required_next_validation?.length && (
                <div className="intel-question-list">
                  {h.required_next_validation.map((q) => <span key={q}>{cleanText(q)}</span>)}
                </div>
              )}
            </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

function AskArkeosPreview({ snapshot }: { snapshot: IntelligenceSnapshot }) {
  const topFragile = snapshot.trade_narratives?.[0];
  const firstSymbol = snapshot.symbol_summaries?.[0];
  const sampleAnswer = topFragile?.summary || firstSymbol?.market_narrative || "Run the intelligence snapshot to populate a live evidence-backed answer.";

  return (
    <section className="intel-ask">
      <div>
        <span className="intel-kicker">Ask Arkeos</span>
        <h2>Queryable intelligence (preview)</h2>
        <p className="intel-panel-lead">
          Natural-language answers will cite this same evidence — no trade authority. The line below is a live sample
          from the current snapshot, not a chat model.
        </p>
        <p className="intel-ask-body">
          Today the helper is deterministic; optional wording layer sits strictly on top of the packet.
        </p>
      </div>
      <div className="intel-ask-card">
        <div className="intel-prompt">Sample: &ldquo;What does the desk highlight right now?&rdquo;</div>
        <p className="intel-ask-sample">{cleanText(sampleAnswer)}</p>
        <span className="intel-ask-sources">
          Pulled from the first open trade narrative if present, otherwise the first symbol summary · snapshot{" "}
          {shortTime(snapshot.generated_at_utc)} · provenance: context tape, enhancement logs, PMM trace.
        </span>
      </div>
    </section>
  );
}

type IntelTab = "overview" | "symbols" | "trades" | "evidence" | "research";

const INTEL_TABS: Array<{ id: IntelTab; label: string; helper: string }> = [
  { id: "overview", label: "Full desk", helper: "All panels" },
  { id: "symbols", label: "Symbol State", helper: "Per-symbol read" },
  { id: "trades", label: "Active Trades", helper: "Thesis vs path" },
  { id: "evidence", label: "Evidence", helper: "What changed" },
  { id: "research", label: "Research", helper: "Hypotheses queue" },
];

const TAB_VIEW_LABEL: Record<IntelTab, string> = {
  overview: "Full desk — all panels in one scroll",
  symbols: "Symbol state — regime, flow, structure, 4h path",
  trades: "Active trades — health, entry vs in-trade path",
  evidence: "Evidence — latest timestamped intelligence events",
  research: "Research — hypotheses awaiting validation",
};

function IntelligenceDeskHeader({
  snapshot,
  eventsSource,
}: {
  snapshot: IntelligenceSnapshot;
  eventsSource: "api" | "snapshot";
}) {
  const live = snapshot.live_portfolio_summary || {};
  const health = snapshot.data_health;
  const freshness = snapshot.freshness;
  const isStale = String(freshness?.status || "").toUpperCase() === "STALE";

  return (
    <section className="intel-desk-header" aria-label="Intelligence desk context">
      <p className="intel-desk-one-liner">
        <strong>Read-only analyst desk</strong> — explains live and snapshot evidence. Does not place trades,
        change PMM, or override risk.
      </p>
      <div className="intel-desk-status" role="status">
        <span className="intel-desk-status-item">
          Narrative snapshot <strong>{shortTime(snapshot.generated_at_utc)}</strong>
        </span>
        <span className="intel-desk-status-item">
          Freshness{" "}
          <strong className={clsToken(isStale ? "WARNING" : "OK")}>
            {freshness?.status || "unknown"}
            {freshness?.age_minutes != null ? ` · ${freshness.age_minutes}m` : ""}
          </strong>
        </span>
        <span className="intel-desk-status-item">
          Data health <strong className={clsToken(health?.overall)}>{health?.overall || "unknown"}</strong>
          {health?.check_count != null ? ` · ${health.check_count} checks` : ""}
        </span>
        <span className="intel-desk-status-item">
          Live row <strong>{live.status || "unknown"}</strong>
        </span>
        <span className="intel-desk-status-item intel-desk-status-item--mono">Events feed: {eventsSource}</span>
      </div>
      <details className="intel-desk-howto">
        <summary>How to read this desk</summary>
        <ol>
          <li>
            <strong>Market state</strong> — Is each symbol moving, where is price vs value, how is flow?
          </li>
          <li>
            <strong>What changed</strong> — Use Evidence for the sequence of warnings and context shifts.
          </li>
          <li>
            <strong>Open trades</strong> — Does thesis still match path and flow? Bias is research-only.
          </li>
          <li>
            <strong>Research</strong> — What should be validated before any policy promotion.
          </li>
          <li>
            <strong>Ask Arkeos</strong> — Future question–answer from the same evidence packet; today, structured
            panels only.
          </li>
        </ol>
      </details>
    </section>
  );
}

function IntelligenceTabs({ active, onChange }: { active: IntelTab; onChange: (tab: IntelTab) => void }) {
  return (
    <>
      <nav className="intel-tabs" aria-label="Intelligence sections">
        {INTEL_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`intel-tab${active === tab.id ? " intel-tab--active" : ""}`}
            onClick={() => onChange(tab.id)}
          >
            <strong>{tab.label}</strong>
            <span>{tab.helper}</span>
          </button>
        ))}
      </nav>
      <p className="intel-tab-context">
        <span className="intel-tab-context-label">Viewing</span> {TAB_VIEW_LABEL[active]}
      </p>
    </>
  );
}

export function Intelligence({ embedded = false }: { embedded?: boolean }) {
  const [activeTab, setActiveTab] = useState<IntelTab>("symbols");
  const snapshotQuery = useQuery({
    queryKey: ["intelligence-snapshot"],
    queryFn: fetchIntelligenceSnapshot,
    refetchInterval: 30_000,
  });
  const eventsQuery = useQuery({
    queryKey: ["intelligence-events", 100],
    queryFn: () => fetchIntelligenceEvents(100),
    refetchInterval: 30_000,
  });

  const snapshot = snapshotQuery.data;
  const events = useMemo(() => {
    if (eventsQuery.data?.events?.length) return eventsQuery.data.events;
    return snapshot?.events || [];
  }, [eventsQuery.data, snapshot]);

  const eventsSource: "api" | "snapshot" = useMemo(
    () => (eventsQuery.data?.events?.length ? "api" : "snapshot"),
    [eventsQuery.data]
  );

  const err = snapshotQuery.error || eventsQuery.error;

  return (
    <main className={`intel-page${embedded ? " intel-page--embedded" : " intel-page--with-lp-nav"}`}>
      {!embedded ? <LandingNav active="intelligence" tone="dark" /> : null}

      {err ? <ErrorState message={getApiErrorMessage(err)} /> : null}

      {!snapshot && !err ? (
        <div className="intel-loading">
          <BrainCircuit size={22} />
          Reading the terminal...
        </div>
      ) : null}

      {snapshot ? (
        <>
          <IntelligenceDeskHeader snapshot={snapshot} eventsSource={eventsSource} />
          <ExecutiveRead snapshot={snapshot} />
          {snapshot.freshness?.status === "STALE" ? (
            <div className="intel-freshness-warning">
              <AlertTriangle size={17} />
              <div>
                <strong>Intelligence narrative is stale.</strong>
                <span>
                  Live KPIs are current, but the narrative snapshot is {snapshot.freshness.age_minutes} minutes old.
                  Restart the Intelligence sidecar or refresh the snapshot generator.
                </span>
              </div>
            </div>
          ) : null}

          <IntelligenceTabs active={activeTab} onChange={setActiveTab} />

          {activeTab === "overview" ? (
            <>
              <SymbolBoard symbols={snapshot.symbol_summaries || []} />
              <TradeHealth trades={snapshot.trade_narratives || []} />
              <AskArkeosPreview snapshot={snapshot} />
            </>
          ) : null}

          {activeTab === "symbols" ? <SymbolBoard symbols={snapshot.symbol_summaries || []} /> : null}
          {activeTab === "trades" ? <TradeHealth trades={snapshot.trade_narratives || []} /> : null}
          {activeTab === "evidence" ? <EventTimeline events={events} eventsSource={eventsSource} /> : null}
          {activeTab === "research" ? <ResearchQueue hypotheses={snapshot.hypotheses || []} /> : null}
          <AskArkeosHelper mode="intelligence" />
        </>
      ) : null}
    </main>
  );
}
