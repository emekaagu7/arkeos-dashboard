import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { fetchMarketTicker, fetchNewsSummary, getApiErrorMessage } from "../lib/api";
import type { NewsCategoryRow, NewsHeadline, NewsSummary } from "../types/news";
import "../styles/landing.css";
import "../styles/news-intel.css";

function ArrowIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M7 17L17 7M17 7H8M17 7v9" />
    </svg>
  );
}

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null;
}

function asCategoryRow(x: unknown): NewsCategoryRow | null {
  if (!isRecord(x)) return null;
  if (typeof x.score === "number" || typeof x.article_count === "number") {
    return x as NewsCategoryRow;
  }
  return null;
}

function formatNewsScore(v: number): string {
  const s = v >= 0 ? `+${v.toFixed(3)}` : v.toFixed(3);
  return s;
}

function formatPct1(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(Number(v))) return "—";
  return `${Number(v).toFixed(1)}%`;
}

function pctValue(v: number | null | undefined): number {
  if (v == null || !Number.isFinite(Number(v))) return 50;
  return Math.max(0, Math.min(100, Number(v)));
}

function formatShortTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "—";
  const diff = Date.now() - t;
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h}h ago`;
  return new Date(t).toISOString().slice(0, 16).replace("T", " ");
}

function tagPillClass(tag: string): string {
  const u = tag.toUpperCase();
  if (u === "BULLISH") return "ns-pill ns-pill--bull";
  if (u === "BEARISH") return "ns-pill ns-pill--bear";
  return "ns-pill ns-pill--neutral";
}

function pmBiasLabel(v: number): string {
  if (v >= 60) return "strong up bias";
  if (v >= 55) return "up bias";
  if (v <= 40) return "strong down bias";
  if (v <= 45) return "down bias";
  return "balanced";
}

function pmQuestion(symbol: string): string {
  return `${symbol} up by day close?`;
}

function humanizeToken(s: string): string {
  const clean = (s || "").replace(/_/g, " ").trim().toLowerCase();
  if (!clean) return "";
  return clean.replace(/\b\w/g, (c) => c.toUpperCase());
}

const CAT_ORDER = ["CRYPTO", "MACRO", "REGULATION", "STOCKS", "GEOPOLITICS"] as const;
const STRIP_SYMBOLS = ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT", "RENDERUSDT", "AVAXUSDT", "DOGEUSDT"] as const;

type QuoteRow = { symbol: string; lastPrice: number; priceChangePercent: number };

function useReveal() {
  useEffect(() => {
    const els = document.querySelectorAll<HTMLElement>(".reveal");
    if (!els.length) return;
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("in");
            io.unobserve(e.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: "0px 0px -8% 0px" }
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  });
}

function symbolLabel(symbol: string): string {
  return symbol.endsWith("USDT") ? `${symbol.slice(0, -4)}/USDT` : symbol;
}

function formatPrice(v: number): string {
  if (!Number.isFinite(v)) return "—";
  if (v >= 1000) return v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (v >= 1) return v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return v.toLocaleString(undefined, { minimumFractionDigits: 4, maximumFractionDigits: 4 });
}

function formatPct(v: number): string {
  if (!Number.isFinite(v)) return "—";
  return `${v >= 0 ? "+" : ""}${v.toFixed(2)}%`;
}

function formatVolume(v: number | null | undefined): string {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return "no volume";
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(0)}K`;
  return `$${n.toFixed(0)}`;
}

function collectorLabel(s: string): string {
  return humanizeToken(s.replace("cryptocurrency_cv", "cryptocurrency cv"));
}

function useTickerStrip(symbols: readonly string[]) {
  return useQuery({
    queryKey: ["news-ticker", symbols.join(",")],
    queryFn: async () => {
      const res = await fetchMarketTicker([...symbols]);
      const items: QuoteRow[] = Array.isArray(res.items)
        ? res.items
            .map((r) => ({
              symbol: String(r.symbol),
              lastPrice: Number(r.lastPrice),
              priceChangePercent: Number(r.priceChangePercent),
            }))
            .filter((r) => Number.isFinite(r.lastPrice) && Number.isFinite(r.priceChangePercent))
        : [];
      return items;
    },
    staleTime: 10_000,
    refetchInterval: 15_000,
  });
}

function MarketStrip({ rows }: { rows: QuoteRow[] }) {
  if (!rows.length) return null;
  return (
    <div className="ns-market-strip reveal in" aria-label="Live market strip">
      <div className="ns-market-track">
        {rows.concat(rows).map((r, i) => (
          <span className="ns-market-item" key={`${r.symbol}-${i}`}>
            <span className="ns-market-sym">{symbolLabel(r.symbol)}</span>
            <span>{formatPrice(r.lastPrice)}</span>
            <span className={r.priceChangePercent >= 0 ? "ns-up" : "ns-down"}>{formatPct(r.priceChangePercent)}</span>
            <span className="ns-market-dot" />
          </span>
        ))}
      </div>
    </div>
  );
}

function NewsNav() {
  const navigate = useNavigate();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const go = useCallback(
    (id: string) => {
      setMenuOpen(false);
      if (id === "landing") navigate("/");
      else if (id === "signals") navigate("/signals");
      else if (id === "terminal") navigate("/terminal");
      else if (id === "intelligence") navigate("/intelligence");
      else if (id === "education") navigate("/education");
      else if (id === "news") navigate("/news");
      else if (id === "access") navigate("/terminal");
    },
    [navigate]
  );

  const links = [
    { id: "landing", label: "Home" },
    { id: "signals", label: "Signals" },
    { id: "intelligence", label: "Intelligence" },
    { id: "education", label: "Education" },
    { id: "news", label: "News" },
    { id: "access", label: "Access" },
  ];

  return (
    <header className={`lp-nav${scrolled ? " lp-nav--scrolled" : ""}`}>
      <div className="lp-wrap lp-nav-inner">
        <button type="button" className="lp-nav-brand" onClick={() => go("landing")}>
          <div className="lp-nav-wordmark">
            Arkeos<span className="lp-nav-dot">.</span>
          </div>
        </button>

        <nav className="lp-nav-links" aria-label="Primary navigation">
          {links.map((link) => (
            <button
              type="button"
              key={link.id}
              className={`lp-nav-link${link.id === "news" ? " active" : ""}`}
              aria-current={link.id === "news" ? "page" : undefined}
              onClick={() => go(link.id)}
            >
              {link.label}
            </button>
          ))}
        </nav>

        <div className="lp-nav-actions">
          <button type="button" className="lp-btn lp-btn--ghost lp-btn--sm" onClick={() => go("terminal")}>
            Log in
          </button>
          <button type="button" className="lp-btn lp-btn--primary lp-btn--sm" onClick={() => go("terminal")}>
            Open Terminal <ArrowIcon size={12} />
          </button>
        </div>

        <button className="lp-nav-hamburger" aria-label="Menu" type="button" onClick={() => setMenuOpen(!menuOpen)}>
          <span className={menuOpen ? "open" : ""} />
        </button>
      </div>

      {menuOpen && (
        <div className="lp-nav-mobile">
          {links.map((link) => (
            <button
              type="button"
              key={link.id}
              className="lp-nav-mobile-link"
              onClick={() => go(link.id)}
            >
              {link.label}
            </button>
          ))}
          <button type="button" className="lp-btn lp-btn--primary lp-mobile-cta" onClick={() => go("terminal")}>
            Open Terminal <ArrowIcon size={12} />
          </button>
        </div>
      )}
    </header>
  );
}

function HeadlineRow({ h }: { h: NewsHeadline }) {
  const score = Number(h.final_score);
  const conf = Number(h.confidence);
  const keyword = Number(h.keyword_score);
  const llmScore = Number(h.llm_score);
  const llmConf = Number(h.llm_confidence);
  const scoreStr = Number.isFinite(score) ? score.toFixed(2) : "—";
  const confStr = Number.isFinite(conf) ? conf.toFixed(2) : "—";

  const evidence = [
    ...(h.bullish_hits ?? []).slice(0, 3).map((x) => `bull:${x}`),
    ...(h.bearish_hits ?? []).slice(0, 3).map((x) => `bear:${x}`),
    h.neutral_override ? "neutral dampener" : "",
    h.llm_reasoning ? `llm:${h.llm_reasoning}` : "",
  ].filter(Boolean);

  return (
    <article className="ns-headline-row">
      <div className="ns-headline-title">{h.title}</div>
      <div className="ns-headline-meta">
        <span className="ns-mono-muted">{h.source}</span>
        <span className="ns-pill ns-pill--cat">{h.category}</span>
        <span className={tagPillClass(h.tag)}>{h.tag}</span>
        {h.llm_used && <span className="ns-pill ns-pill--llm">LLM</span>}
        {h.collector && <span className="ns-mono-muted">{h.collector}</span>}
      </div>
      <div className="ns-headline-foot">
        <span className="ns-headline-score">
          score {scoreStr} · conf {confStr}
          {Number.isFinite(keyword) ? ` · kw ${keyword.toFixed(2)}` : ""}
          {h.llm_used && Number.isFinite(llmScore) ? ` · llm ${llmScore.toFixed(2)}` : ""}
          {h.llm_used && Number.isFinite(llmConf) ? `/${llmConf.toFixed(2)}` : ""}
        </span>
        {h.url ? (
          <a className="ns-headline-link" href={h.url} target="_blank" rel="noreferrer">
            source ↗
          </a>
        ) : (
          <span className="ns-mono-muted"> </span>
        )}
      </div>
      {evidence.length > 0 && <div className="ns-headline-evidence">{evidence.join(" · ")}</div>}
    </article>
  );
}

function PolymarketMarkets({ data, standalone = false }: { data: NewsSummary; standalone?: boolean }) {
  const pm = data.polymarket ?? {};
  const pmComposite = pctValue(pm.composite ?? null);
  const assets = pm.assets ?? {};
  const pmRows = [
    { key: "BTC", value: pctValue(assets.BTC?.prob ?? pm.btc ?? null), meta: assets.BTC },
    { key: "ETH", value: pctValue(assets.ETH?.prob ?? pm.eth ?? null), meta: assets.ETH },
    { key: "SOL", value: pctValue(assets.SOL?.prob ?? pm.sol ?? null), meta: assets.SOL },
  ];
  const wrapperClass = standalone ? "ns-pm-standalone reveal in" : "";

  const blockClass = standalone ? "ns-pm-block ns-pm-block--standalone" : "ns-pm-block";

  return (
    <div className={wrapperClass}>
      {standalone && (
        <>
          <div className="ns-section-eyebrow">04a · Prediction market read</div>
          <h3 className="ns-pm-standalone-title">Where real money is pricing direction.</h3>
          <p className="ns-pm-standalone-copy">
            Polymarket \"Up or Down by day close\" markets for BTC, ETH, and SOL. This is crowd pricing, not certainty.
          </p>
        </>
      )}
      <div className={blockClass} aria-label="Polymarket daily snapshot">
        <div className="ns-pm-head">
          <span className="ns-pm-title">Polymarket Daily Markets</span>
          <span className="ns-pm-composite">
            Composite <strong>{formatPct1(pm.composite ?? null)}</strong>
            <span className="ns-mono-muted"> · {pm.market_count ?? 0}/3 live</span>
          </span>
        </div>
        <div className="ns-pm-progress">
          <div className="ns-pm-progress-fill" style={{ width: `${pmComposite}%` }} />
        </div>
        <div className="ns-pm-grid">
          {pmRows.map((row) => {
            const no = 100 - row.value;
            const live = row.meta?.had_market === true;
            return (
              <div key={row.key} className={`ns-pm-card${live ? "" : " ns-pm-card--missing"}`}>
                <div className="ns-pm-card-top">
                  <span>{pmQuestion(row.key)}</span>
                  {!live && <span className="ns-flag">missing</span>}
                </div>
                <div className="ns-pm-yn">
                  <span className="ns-pm-yes">YES {row.value.toFixed(1)}%</span>
                  <span className="ns-pm-no">NO {no.toFixed(1)}%</span>
                </div>
                <div className="ns-pm-meta mono">
                  {live ? `${formatVolume(row.meta?.volume)} · ${(row.meta?.title || "daily market").slice(0, 46)}` : "neutral default, no qualifying market"}
                </div>
                <div className="ns-pm-mini ns-pm-mini--dual">
                  <div className="ns-pm-mini-fill ns-pm-mini-fill--yes" style={{ width: `${row.value}%` }} />
                  <div className="ns-pm-mini-fill ns-pm-mini-fill--no" style={{ width: `${no}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function SourceHealthPanel({ data }: { data: NewsSummary }) {
  const health = data.source_health;
  if (!health?.collectors) return null;
  const rows = Object.entries(health.collectors);

  return (
    <div className="ns-source-health reveal in" aria-label="News source health">
      <div className="ns-source-health-head">
        <span>Source health</span>
        <strong>{humanizeToken(health.verdict_quality ?? "unknown")}</strong>
      </div>
      <div className="ns-source-grid">
        {rows.map(([name, row]) => (
          <div key={name} className={`ns-source-cell${row.active ? " active" : ""}`}>
            <span>{collectorLabel(name)}</span>
            <strong>{row.article_count ?? 0}</strong>
            <em>{row.latest_collected_at ? formatShortTime(row.latest_collected_at) : "inactive"}</em>
          </div>
        ))}
      </div>
    </div>
  );
}

function VerdictPanel({ data }: { data: NewsSummary }) {
  const [showStory, setShowStory] = useState(false);
  const v = data.verdict;
  const flags = (v.quality_flags || "")
    .split("|")
    .map((s) => s.trim())
    .filter(Boolean);

  const breakdown = v.collector_breakdown ?? {};
  const mix = Object.entries(breakdown)
    .map(([k, n]) => `${k}:${n}`)
    .join(" · ");

  const pmComposite = pctValue(data.polymarket?.composite ?? null);

  return (
    <div className="ns-verdict-card reveal in">
      <div className="ns-verdict-eyebrow">
        <span className="ns-live-dot" aria-hidden="true" />
        narrative verdict · updated {formatShortTime(data.generated_at_utc)}
      </div>
      <div className="ns-verdict-head">
        <span className="ns-verdict-label">{humanizeToken(v.label)}</span>
        <span className="ns-verdict-conviction">{humanizeToken(v.conviction)}</span>
      </div>
      <div className="ns-verdict-subline">
        News score {formatNewsScore(Number(v.news_score))} · crowd signal {formatPct1(data.polymarket?.composite ?? null)} (
        {pmBiasLabel(pmComposite)})
      </div>
      <div className="ns-verdict-scroll">
        <PolymarketMarkets data={data} />
        <div className="ns-ask-row">
          <button type="button" className="lp-btn lp-btn--light lp-btn--sm" onClick={() => setShowStory((s) => !s)}>
            {showStory ? "Hide Arkeos Narrative" : "Ask Arkeos"}
          </button>
          <span className="ns-ask-hint mono">{showStory ? "LLM story expanded" : "Click to reveal full story"}</span>
        </div>
        {showStory && (
          <div className="ns-story-wrap">
            <p className="ns-verdict-narrative">{v.story || v.narrative || "No narrative available."}</p>
          </div>
        )}
      </div>

      {flags.length > 0 && (
        <div className="ns-flags" aria-label="Data quality flags">
          {flags.map((f) => (
            <span key={f} className="ns-flag">
              {humanizeToken(f)}
            </span>
          ))}
        </div>
      )}

      <div className="ns-verdict-footer">
        sources · {mix || "unknown mix"} · {v.source_count ?? 0} outlets · LLM coverage{" "}
        {Math.round((v.llm_coverage ?? 0) * 100)}% ({v.llm_count ?? 0} articles)
      </div>
    </div>
  );
}

function CategoryMatrix({ data }: { data: NewsSummary }) {
  const cs = data.category_scores ?? {};
  return (
    <div className="ns-cat-grid" role="list">
      {CAT_ORDER.map((key) => {
        const row = asCategoryRow(cs[key]);
        const active = row?.active !== false && (row?.article_count ?? 0) > 0;
        const score = row?.score ?? 0;
        const n = row?.article_count ?? 0;
        const bull = row?.bullish_count ?? 0;
        const bear = row?.bearish_count ?? 0;
        return (
          <div className="ns-cat-cell reveal in" key={key} role="listitem">
            <div className="ns-cat-name">{key}</div>
            <div className="ns-cat-score" style={{ color: !active ? "var(--lp-ink-mute)" : undefined }}>
              {active ? `${score >= 0 ? "+" : ""}${score.toFixed(3)}` : "—"}
            </div>
            <div className="ns-cat-count">
              {active ? `${n} articles · ${bull}↑ ${bear}↓` : "no signal"}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function News() {
  const navigate = useNavigate();
  const { data: tickerRows = [] } = useTickerStrip(STRIP_SYMBOLS);
  const { data, isLoading, error, isFetching, refetch } = useQuery<NewsSummary>({
    queryKey: ["news-summary"],
    queryFn: fetchNewsSummary,
    staleTime: 20_000,
    refetchInterval: 60_000,
  });

  useReveal();

  const errMsg = error ? getApiErrorMessage(error) : null;

  return (
    <div className="lp-root news-intel">
      <NewsNav />

      <main className="ns-main lp-paper-grid">
        <div className="lp-wrap">
          <section className="ns-hero reveal in" aria-labelledby="news-hero-heading">
            <div className="lp-hero-eyebrow">
              <span className="lp-eyebrow">Arkeos · Narrative Intel</span>
              <span className="lp-divider-line" aria-hidden="true" />
              <span className="lp-eyebrow">RSS · NewsAPI · Polymarket</span>
            </div>

            <h1 id="news-hero-heading" className="lp-section-title" style={{ maxWidth: "14ch" }}>
              What the tape is <span className="lp-ital">saying</span> today.
            </h1>

            <p className="ns-hero-kicker">
              A live fusion of headline flow, sentiment tagging, and prediction-market odds — presented with the same
              restraint as the terminal: structure first, decoration never.
            </p>

            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 22 }}>
              <button type="button" className="lp-btn lp-btn--primary lp-btn--sm" onClick={() => refetch()} disabled={isFetching}>
                {isFetching ? "Refreshing…" : "Refresh snapshot"}
              </button>
              <button type="button" className="lp-btn lp-btn--ghost lp-btn--sm" onClick={() => navigate("/")}>
                Back to overview <ArrowIcon size={12} />
              </button>
            </div>

            {isLoading && <div className="ns-skeleton" aria-busy="true" />}

            {errMsg && (
              <div className="ns-error" role="alert">
                Could not load the news snapshot. Ensure the dashboard API is running and arkeos-news has written{" "}
                <span className="mono">news_dashboard_snapshot.json</span>.
                <span className="mono">{errMsg}</span>
              </div>
            )}

            {data && (
              <div className="ns-stat-strip reveal" aria-label="Verdict at a glance">
                <div className="ns-stat-cell">
                  <div className="ns-stat-label">Verdict</div>
                  <div className="ns-stat-value">
                    {humanizeToken(data.verdict.label)}
                  </div>
                  <div className="ns-stat-sub mono">{humanizeToken(data.verdict.conviction)}</div>
                </div>
                <div className="ns-stat-cell">
                  <div className="ns-stat-label">News score</div>
                  <div className="ns-stat-value mono">{formatNewsScore(Number(data.verdict.news_score))}</div>
                  <div className="ns-stat-sub">weighted narrative pressure</div>
                </div>
                <div className="ns-stat-cell">
                  <div className="ns-stat-label">PM composite</div>
                  <div className="ns-stat-value mono">{formatPct1(data.polymarket?.composite ?? null)}</div>
                  <div className="ns-stat-sub">daily “Up” probability mix</div>
                </div>
                <div className="ns-stat-cell">
                  <div className="ns-stat-label">Headlines</div>
                  <div className="ns-stat-value mono">{data.top_headlines?.length ?? 0}</div>
                  <div className="ns-stat-sub">ranked by |score| × confidence</div>
                </div>
                <div className="ns-stat-cell">
                  <div className="ns-stat-label">As of</div>
                  <div className="ns-stat-value mono" style={{ fontSize: 13 }}>
                    {formatShortTime(data.generated_at_utc)}
                  </div>
                  <div className="ns-stat-sub">UTC snapshot</div>
                </div>
              </div>
            )}
          </section>

          {data && (
            <>
              <section className="ns-section" aria-labelledby="news-split-heading">
                <div className="ns-section-eyebrow">04 · Surface + synthesis</div>
                <h2 id="news-split-heading" className="ns-section-title">
                  Headlines on the <span className="lp-ital">left</span>. Verdict on the right.
                </h2>
                <MarketStrip rows={tickerRows} />
                <SourceHealthPanel data={data} />
                <PolymarketMarkets data={data} standalone />

                <div className="ns-split">
                  <div className="ns-headlines-card reveal in">
                    <div className="ns-headlines-chrome">
                      <span className="ns-headlines-chrome-title">Top stories · curated</span>
                      <span className="mono" style={{ fontSize: 11, color: "var(--lp-ink-mute)" }}>
                        {data.top_headlines?.length ?? 0} rows
                      </span>
                    </div>
                    <div className="ns-headlines-list">
                      {(data.top_headlines ?? []).length === 0 ? (
                        <div style={{ padding: 28, color: "var(--lp-ink-soft)", fontSize: 14 }}>
                          No ranked headlines in this snapshot. Run a collection cycle with fresh articles.
                        </div>
                      ) : (
                        (data.top_headlines ?? []).map((h, i) => <HeadlineRow key={`${h.url ?? h.title}-${i}`} h={h} />)
                      )}
                    </div>
                  </div>

                  <VerdictPanel data={data} />
                </div>
              </section>

              <section className="ns-section" aria-labelledby="news-cat-heading">
                <div className="ns-section-eyebrow">05 · Category pressure</div>
                <h2 id="news-cat-heading" className="ns-section-title">
                  Where conviction <span className="lp-ital">clusters</span>.
                </h2>
                <p style={{ maxWidth: 640, fontSize: 15, lineHeight: 1.65, color: "var(--lp-ink-soft)", marginTop: 12 }}>
                  Each bucket is scored from tagged articles in the current verdict window. Thin buckets (regulation,
                  geopolitics) should be read as directional hints, not standalone thesis drivers.
                </p>
                <CategoryMatrix data={data} />
              </section>
            </>
          )}
        </div>
      </main>

      <footer style={{ borderTop: "1px solid var(--lp-line-soft)", background: "var(--lp-paper)" }}>
        <div className="lp-wrap" style={{ padding: "22px 0", display: "flex", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
          <span className="mono" style={{ fontSize: 11, color: "var(--lp-ink-mute)" }}>
            arkeos.news · snapshot-driven UI
          </span>
          <span className="mono" style={{ fontSize: 11, color: "var(--lp-ink-mute)" }}>
            API {`${window.location.origin}/api`}
          </span>
        </div>
      </footer>
    </div>
  );
}
