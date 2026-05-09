import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, BarChart3, CircleAlert, RadioTower, ShieldCheck } from "lucide-react";
import {
  fetchActivePositions,
  fetchIntelligenceSnapshot,
  fetchPortfolio,
  getApiErrorMessage,
  type ActivePosition,
} from "../lib/api";
import { buildSignalsAskPacket } from "../lib/askArkeosContext";
import type { PortfolioTrade } from "../types/portfolio";
import { AskArkeosHelper } from "../components/AskArkeosHelper";
import { LandingNav } from "../components/LandingNav";
import "../styles/landing.css";
import "../styles/platform.css";

type SignalSection = "michael-love" | "active" | "closed" | "workflow" | "blocked" | "future";

const signalSections: Array<{ id: SignalSection; title: string; helper: string; disabled?: boolean }> = [
  { id: "michael-love", title: "Michael's Love II", helper: "EMA strategy overview" },
  { id: "active", title: "Active Signals", helper: "Open live book" },
  { id: "closed", title: "Closed Signals", helper: "Recent outcomes" },
  { id: "workflow", title: "Inspection Workflow", helper: "How to inspect a signal" },
  { id: "blocked", title: "Blocked Signals", helper: "Future research log", disabled: true },
  { id: "future", title: "Future Strategies", helper: "VP, liq, flow scalp slots" },
];

function fmtNum(v: unknown, digits = 2): string {
  const n = Number(v);
  if (!Number.isFinite(n)) return "-";
  return n.toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function fmtPct(v: unknown, digits = 1): string {
  const n = Number(v);
  if (!Number.isFinite(n)) return "-";
  return `${n >= 0 ? "+" : ""}${n.toFixed(digits)}%`;
}

function clean(v: unknown): string {
  return String(v ?? "-")
    .replace(/_/g, " ")
    .replace(/\|/g, " / ")
    .replace(/\s+/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (m) => m.toUpperCase());
}

function symbolShort(symbol?: string | null): string {
  return String(symbol || "-").replace("USDT", "");
}

function gradeTone(grade?: string | null): string {
  const g = String(grade || "").toUpperCase();
  if (g === "A") return "platform-chip platform-chip--good";
  if (g === "B") return "platform-chip platform-chip--watch";
  if (g === "C" || g === "D") return "platform-chip platform-chip--bad";
  return "platform-chip";
}

function sideTone(side?: string | null): string {
  const s = String(side || "").toUpperCase();
  if (s.includes("LONG")) return "platform-chip platform-chip--good";
  if (s.includes("SHORT")) return "platform-chip platform-chip--bad";
  return "platform-chip";
}

function activeSignalThesis(position: ActivePosition): string {
  const ctx = position.entry_context || {};
  const regime = clean((ctx.regime as string) || (position.regime?.label as string) || "unknown regime");
  const vp = clean((ctx.vp_context as string) || (ctx.deep_vp_context as string) || "value context unavailable");
  const va = clean((ctx.va_position as string) || (ctx.deep_va_position as string) || "location unavailable");
  return `${symbolShort(position.symbol)} ${clean(position.side)} is active at ${fmtPct(position.unrealized_roe_pct, 1)}. Entry context: ${regime}, ${vp}, ${va}.`;
}

function closedSignalThesis(trade: PortfolioTrade): string {
  const result = Number(trade.roe_pct);
  const outcome = Number.isFinite(result) && result >= 0 ? "worked" : "failed";
  return `${symbolShort(trade.symbol)} ${clean(trade.side)} ${outcome} with ${fmtPct(trade.roe_pct, 1)} ROE. Exit: ${clean(trade.exit_reason)}.`;
}

function SignalStat({ label, value, tone }: { label: string; value: string; tone?: "good" | "bad" | "watch" }) {
  return (
    <div className={`platform-stat${tone ? ` platform-stat--${tone}` : ""}`}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function ActiveSignalCard({ position }: { position: ActivePosition }) {
  const ctx = position.entry_context || {};
  const grade = String(ctx.confluence_grade || ctx.grade || "-");
  return (
    <article className="signal-card signal-card--active">
      <div className="signal-card-head">
        <div>
          <span className="platform-kicker">Active signal</span>
          <h3>{symbolShort(position.symbol)} {clean(position.side)}</h3>
        </div>
        <span className={sideTone(position.side)}>{clean(position.side)}</span>
      </div>
      <p>{activeSignalThesis(position)}</p>
      <div className="signal-chip-row">
        <span className={gradeTone(grade)}>Grade {grade}</span>
        <span className="platform-chip">{position.mode || "Live"}</span>
        <span className="platform-chip">Age {fmtNum(position.age_minutes, 0)}m</span>
      </div>
      <div className="signal-metrics">
        <SignalStat label="Entry" value={fmtNum(position.entry_price, position.entry_price < 10 ? 4 : 2)} />
        <SignalStat label="Current" value={fmtNum(position.current_price, position.current_price < 10 ? 4 : 2)} />
        <SignalStat label="ROE" value={fmtPct(position.unrealized_roe_pct, 1)} tone={position.unrealized_roe_pct >= 0 ? "good" : "bad"} />
        <SignalStat label="Max ROE" value={fmtPct(position.max_roe_pct, 1)} />
      </div>
      <div className="signal-actions">
        <Link to="/terminal/deep-view">Inspect Deep View <ArrowRight size={13} /></Link>
        <Link to="/terminal/fundamentals">Inspect Fundamentals <ArrowRight size={13} /></Link>
      </div>
    </article>
  );
}

function ClosedSignalCard({ trade }: { trade: PortfolioTrade }) {
  const roe = Number(trade.roe_pct);
  return (
    <article className="signal-card">
      <div className="signal-card-head">
        <div>
          <span className="platform-kicker">Closed signal</span>
          <h3>{symbolShort(trade.symbol)} {clean(trade.side)}</h3>
        </div>
        <span className={Number.isFinite(roe) && roe >= 0 ? "platform-chip platform-chip--good" : "platform-chip platform-chip--bad"}>
          {Number.isFinite(roe) && roe >= 0 ? "Win" : "Loss"}
        </span>
      </div>
      <p>{closedSignalThesis(trade)}</p>
      <div className="signal-chip-row">
        <span className={gradeTone(trade.confluence_grade)}>Grade {trade.confluence_grade || "-"}</span>
        <span className="platform-chip">{clean(trade.vp_context)}</span>
        <span className="platform-chip">{clean(trade.va_position)}</span>
      </div>
      <div className="signal-metrics">
        <SignalStat label="Entry" value={fmtNum(trade.entry_price, Number(trade.entry_price) < 10 ? 4 : 2)} />
        <SignalStat label="Exit" value={fmtNum(trade.exit_price, Number(trade.exit_price) < 10 ? 4 : 2)} />
        <SignalStat label="ROE" value={fmtPct(trade.roe_pct, 1)} tone={Number.isFinite(roe) && roe >= 0 ? "good" : "bad"} />
        <SignalStat label="Held" value={`${trade.bars_held ?? "-"} bars`} />
      </div>
    </article>
  );
}

export function Signals() {
  const [section, setSection] = useState<SignalSection>("michael-love");
  const positionsQuery = useQuery({
    queryKey: ["signals-active-positions"],
    queryFn: fetchActivePositions,
    refetchInterval: 15_000,
  });
  const portfolioQuery = useQuery({
    queryKey: ["signals-portfolio"],
    queryFn: fetchPortfolio,
    refetchInterval: 30_000,
  });
  const intelligenceQuery = useQuery({
    queryKey: ["signals-intelligence"],
    queryFn: fetchIntelligenceSnapshot,
    refetchInterval: 30_000,
  });

  const active = positionsQuery.data?.positions || [];
  const closed = useMemo(() => (portfolioQuery.data?.trades || []).slice(0, 10), [portfolioQuery.data]);
  const summary = portfolioQuery.data;
  const events = intelligenceQuery.data?.events || [];
  const err = positionsQuery.error || portfolioQuery.error || intelligenceQuery.error;
  const askPacket = useMemo(
    () =>
      buildSignalsAskPacket({
        route: "/signals",
        selectedSection: section,
        activePositions: active,
        portfolio: summary,
        intelligence: intelligenceQuery.data,
        events,
      }),
    [active, events, intelligenceQuery.data, section, summary]
  );

  return (
    <main className="platform-page platform-page--dark platform-page--with-lp-nav">
      <LandingNav active="signals" tone="dark" />
      <div className="platform-workspace">
        <aside className="platform-sidebar">
          <span className="platform-kicker">Signal desk</span>
          <h2 className="platform-sidebar-title">Strategies</h2>
          <nav className="platform-sidebar-nav" aria-label="Signal sections">
            {signalSections.map((item) => (
              <button
                key={item.id}
                type="button"
                disabled={item.disabled}
                className={`platform-sidebar-button${section === item.id ? " platform-sidebar-button--active" : ""}`}
                onClick={() => setSection(item.id)}
              >
                <strong>{item.title}</strong>
                <span>{item.helper}</span>
              </button>
            ))}
          </nav>
        </aside>

        <div className="platform-content-stack">
          <section className="platform-hero platform-hero--signals platform-hero--compact">
            <div>
              <span className="platform-kicker">Current strategy</span>
              <h1>Michael's Love II</h1>
              <p>
                EMA flip strategy with PMM monitoring, live context logging, and evidence-driven research.
                Signals are the front door; Terminal pages are the evidence room.
              </p>
              <div className="platform-hero-actions">
                <Link to="/terminal/deep-view">Open Terminal</Link>
                <Link to="/education">Learn the framework</Link>
              </div>
            </div>
            <div className="platform-summary-grid">
              <SignalStat label="Closed Trades" value={String(summary?.total_trades ?? "-")} />
              <SignalStat label="Win Rate" value={fmtPct(summary?.win_rate, 1)} tone={(summary?.win_rate ?? 0) >= 50 ? "good" : "bad"} />
              <SignalStat label="PnL USD" value={summary?.pnl_usd == null ? "-" : `${summary.pnl_usd >= 0 ? "+" : ""}$${fmtNum(summary.pnl_usd, 2)}`} tone={(summary?.pnl_usd ?? 0) >= 0 ? "good" : "bad"} />
              <SignalStat label="Open Signals" value={String(active.length)} tone={active.length ? "watch" : undefined} />
            </div>
          </section>

          {err ? (
            <div className="platform-error">
              <CircleAlert size={17} />
              {getApiErrorMessage(err)}
            </div>
          ) : null}

          {(section === "michael-love" || section === "active") && (
            <section className="platform-panel">
              <div className="platform-panel-head">
                <div>
                  <span className="platform-kicker">Live book</span>
                  <h2>Active signals</h2>
                  <p>Open EMA strategy positions, framed as explainable signal cards. Manual execution remains separate.</p>
                </div>
                <RadioTower size={22} />
              </div>
              {active.length ? (
                <div className="signal-grid">
                  {active.map((position) => (
                    <ActiveSignalCard key={`${position.symbol}-${position.timeframe}-${position.entry_ts_utc}`} position={position} />
                  ))}
                </div>
              ) : (
                <div className="platform-empty">No active signals in the latest live state.</div>
              )}
            </section>
          )}

          {(section === "michael-love" || section === "closed") && (
            <section className="platform-panel">
              <div className="platform-panel-head">
                <div>
                  <span className="platform-kicker">Recent history</span>
                  <h2>Closed signals</h2>
                  <p>The latest completed trades, translated into outcome cards for quick review.</p>
                </div>
                <BarChart3 size={22} />
              </div>
              <div className="signal-list">
                {closed.map((trade, idx) => (
                  <ClosedSignalCard key={`${trade.symbol}-${trade.entry_time}-${idx}`} trade={trade} />
                ))}
              </div>
            </section>
          )}

          {(section === "michael-love" || section === "workflow") && (
            <section className="platform-two-col">
              <div className="platform-panel">
                <div className="platform-panel-head">
                  <div>
                    <span className="platform-kicker">What to inspect</span>
                    <h2>Signal workflow</h2>
                    <p>A new user should not need to guess where to go next after seeing a signal.</p>
                  </div>
                  <ShieldCheck size={22} />
                </div>
                <div className="platform-step-list">
                  <div><strong>1. Read the signal thesis.</strong><span>Direction, grade, live status, and immediate context.</span></div>
                  <div><strong>2. Open Deep View.</strong><span>Check EMA, VP, VAH/VAL/VPOC, HMM, RV, and atom panels.</span></div>
                  <div><strong>3. Open Fundamentals.</strong><span>Check liquidation shelves, whale market orders, walls, OI, and CVD.</span></div>
                  <div><strong>4. Ask Arkeos.</strong><span>Use page-aware explanations to summarize support and conflict.</span></div>
                </div>
              </div>

              <div className="platform-panel">
                <div className="platform-panel-head">
                  <div>
                    <span className="platform-kicker">Latest intelligence events</span>
                    <h2>Context changes</h2>
                    <p>Research-facing events from the latest intelligence snapshot.</p>
                  </div>
                </div>
                <div className="platform-mini-feed">
                  {events.slice(0, 6).map((ev, idx) => (
                    <div key={`${ev.event_id || ev.timestamp_utc}-${idx}`}>
                      <strong>{clean(ev.symbol || "Market")}:</strong> {clean(ev.summary)}
                    </div>
                  ))}
                  {!events.length ? <div>No intelligence events in the latest snapshot.</div> : null}
                </div>
              </div>
            </section>
          )}

          {section === "future" && (
            <section className="platform-panel">
              <div className="platform-panel-head">
                <div>
                  <span className="platform-kicker">Expansion slots</span>
                  <h2>Future strategy families</h2>
                  <p>These are placeholders for later strategy modules built from the same context infrastructure.</p>
                </div>
              </div>
              <div className="education-atom-grid">
                {[
                  ["VP Mean Reversion", "VAL to VPOC / VAH style scalp strategies after context validation."],
                  ["Liquidation Cascade", "Entries built around liquidation shelves with flow confirmation."],
                  ["Whale Flow Continuation", "Sustained institutional flow before price trigger fires."],
                ].map(([title, body]) => (
                  <article className="education-atom-card" key={title}>
                    <span>Future</span>
                    <h3>{title}</h3>
                    <p>{body}</p>
                  </article>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>

      <AskArkeosHelper mode="signals" contextPacket={askPacket} />
    </main>
  );
}
