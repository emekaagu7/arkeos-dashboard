import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { fetchMarketKlines, fetchMarketTicker, type MarketTickerItem } from '../lib/api';
import '../styles/landing.css';

// ─── Types ────────────────────────────────────────────────────────────────────
interface NavProps { activePage: string; onNavigate: (p: string) => void; }
interface HeroProps {
  onNavigate: (p: string) => void;
  solQuote: MarketQuote | null;
  solSeries: number[];
}
interface SectionProps { onNavigate?: (p: string) => void; }
interface FooterProps extends SectionProps {
  quotes: Record<string, MarketQuote>;
}
type MarketQuote = {
  symbol: string;
  lastPrice: number;
  priceChangePercent: number;
};

const LANDING_SYMBOLS = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'RENDERUSDT', 'AVAXUSDT', 'DOGEUSDT'] as const;

function symbolLabel(symbol: string): string {
  return symbol.endsWith('USDT') ? `${symbol.slice(0, -4)}/USDT` : symbol;
}

function formatPrice(value: number): string {
  if (value >= 1000) return value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (value >= 1) return value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return value.toLocaleString(undefined, { minimumFractionDigits: 4, maximumFractionDigits: 4 });
}

function formatPct(value: number): string {
  const signed = value >= 0 ? `+${value.toFixed(2)}` : value.toFixed(2);
  return `${signed}%`;
}

function useLandingQuotes(symbols: readonly string[]) {
  const [quotes, setQuotes] = useState<Record<string, MarketQuote>>({});

  useEffect(() => {
    let cancelled = false;

    async function loadQuotes() {
      try {
        const data = await fetchMarketTicker([...symbols]);
        if (cancelled || !Array.isArray(data.items)) return;
        const next: Record<string, MarketQuote> = {};
        data.items.forEach((row: MarketTickerItem) => {
          const lastPrice = Number(row.lastPrice);
          const priceChangePercent = Number(row.priceChangePercent);
          if (!Number.isFinite(lastPrice) || !Number.isFinite(priceChangePercent)) return;
          next[row.symbol] = {
            symbol: row.symbol,
            lastPrice,
            priceChangePercent,
          };
        });
        setQuotes(next);
      } catch {
        // Keep last known values on network errors.
      }
    }

    loadQuotes();
    const id = setInterval(loadQuotes, 15000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [symbols]);

  return quotes;
}

function useLandingKlines(symbol = 'SOLUSDT', interval = '5m', limit = 80) {
  const [series, setSeries] = useState<number[]>([]);

  useEffect(() => {
    let cancelled = false;

    async function loadKlines() {
      try {
        const data = await fetchMarketKlines(symbol, interval, limit);
        if (cancelled || !Array.isArray(data.closes)) return;
        const closes = data.closes.filter((v) => Number.isFinite(v));
        if (closes.length >= 12) setSeries(closes);
      } catch {
        // Keep last known values on network errors.
      }
    }

    loadKlines();
    const id = setInterval(loadKlines, 30000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [interval, limit, symbol]);

  return series;
}

// ─── Utility: reveal on scroll ────────────────────────────────────────────────
function useReveal() {
  useEffect(() => {
    const els = document.querySelectorAll<HTMLElement>('.reveal');
    if (!els.length) return;
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add('in');
            io.unobserve(e.target);
          }
        });
      },
      { threshold: 0.1, rootMargin: '0px 0px -8% 0px' }
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  });
}

// ─── Arrow icon ───────────────────────────────────────────────────────────────
function ArrowIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M7 17L17 7M17 7H8M17 7v9" />
    </svg>
  );
}

// ─── Nav ──────────────────────────────────────────────────────────────────────
function Nav({ activePage, onNavigate }: NavProps) {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const links = [
    { id: 'landing', label: 'Home' },
    { id: 'signals', label: 'Signals' },
    { id: 'intelligence', label: 'Intelligence' },
    { id: 'education', label: 'Education' },
    { id: 'news', label: 'News' },
    { id: 'access', label: 'Access' },
  ];

  return (
    <header className={`lp-nav${scrolled ? ' lp-nav--scrolled' : ''}`}>
      <div className="lp-wrap lp-nav-inner">
        <button type="button" className="lp-nav-brand" onClick={() => onNavigate('landing')}>
          <div className="lp-nav-wordmark">Arkeos<span className="lp-nav-dot">.</span></div>
        </button>

        <nav className="lp-nav-links" aria-label="Primary navigation">
          {links.map((link) => (
            <button
              type="button"
              key={link.id}
              className={`lp-nav-link${activePage === link.id ? ' active' : ''}`}
              aria-current={activePage === link.id ? 'page' : undefined}
              onClick={() => onNavigate(link.id)}
            >
              {link.label}
            </button>
          ))}
        </nav>

        <div className="lp-nav-actions">
          <button type="button" className="lp-btn lp-btn--ghost lp-btn--sm" onClick={() => onNavigate('terminal')}>
            Log in
          </button>
          <button type="button" className="lp-btn lp-btn--primary lp-btn--sm" onClick={() => onNavigate('terminal')}>
            Open Terminal <ArrowIcon size={12} />
          </button>
        </div>

        <button className="lp-nav-hamburger" aria-label="Menu" onClick={() => setMenuOpen(!menuOpen)}>
          <span className={menuOpen ? 'open' : ''}></span>
        </button>
      </div>

      {menuOpen && (
        <div className="lp-nav-mobile">
          {links.map((link) => (
            <button
              type="button"
              key={link.id}
              className="lp-nav-mobile-link"
              onClick={() => { onNavigate(link.id); setMenuOpen(false); }}
            >
              {link.label}
            </button>
          ))}
          <button type="button" className="lp-btn lp-btn--primary lp-mobile-cta" onClick={() => { onNavigate('terminal'); setMenuOpen(false); }}>
            Open Terminal <ArrowIcon size={12} />
          </button>
        </div>
      )}
    </header>
  );
}

// ─── Hero ─────────────────────────────────────────────────────────────────────
function HeroSection({ onNavigate, solQuote, solSeries }: HeroProps) {
  const hasQuote = solQuote != null;
  const price = solQuote?.lastPrice ?? null;
  const changePct = solQuote?.priceChangePercent ?? null;
  const changeClass = changePct >= 0 ? 'up' : 'down';

  return (
    <section className="lp-hero lp-paper-grid" aria-labelledby="hero-heading">
      <div className="lp-wrap">
        <div className="lp-hero-eyebrow reveal in">
          <span className="lp-eyebrow">Arkeos · ESTD 2024</span>
          <span className="lp-divider-line" aria-hidden="true" />
          <span className="lp-eyebrow">Quantitative Futures Research</span>
        </div>

        <h1 id="hero-heading" className="lp-display reveal in lp-reveal-d1">
          Read the market<br />
          <span className="lp-ital">before</span> it moves.
        </h1>

        <p className="lp-hero-sub reveal in lp-reveal-d2">
          Arkeos turns raw exchange data into structured conviction. Energy, positioning,
          and confirmation - three atoms that map the book in real time.
        </p>

        <div className="lp-hero-cta reveal in lp-reveal-d3">
          <button type="button" className="lp-btn lp-btn--primary lp-btn--arrow" onClick={() => onNavigate('terminal')}>
            Open Terminal <ArrowIcon />
          </button>
          <button type="button" className="lp-btn lp-btn--ghost lp-btn--arrow" onClick={() => onNavigate('signals')}>
            View Signals <ArrowIcon />
          </button>
          <button type="button" className="lp-btn lp-btn--ghost lp-btn--arrow" onClick={() => onNavigate('intelligence')}>
            Meet Arkeos Intelligence <ArrowIcon />
          </button>
        </div>

        <div className="lp-hero-meta reveal in lp-reveal-d3">
          {[
            { label: 'Markets', value: 'Perpetual futures' },
            { label: 'Venues', value: 'Binance · Bybit · OKX' },
            { label: 'Latency', value: '~120ms median', mono: true },
            { label: 'Coverage', value: '42 symbols', mono: true },
            { label: 'Since', value: 'Q2 2024', mono: true },
          ].map(({ label, value, mono }) => (
            <div className="lp-hero-meta-item" key={label}>
              <div className="lp-hero-meta-label">{label}</div>
              <div className={`lp-hero-meta-value${mono ? ' mono' : ''}`}>{value}</div>
            </div>
          ))}
        </div>

        {/* Live terminal preview card */}
        <div className="lp-hero-card reveal in lp-reveal-d4" aria-label="Live terminal preview">
          <div className="lp-terminal-chrome">
            <span className="lp-dot" /><span className="lp-dot" /><span className="lp-dot" />
            <span className="lp-terminal-address mono">arkeos.terminal / SOLUSDT · live · binance 24h</span>
          </div>
          <div className="lp-terminal-body">
            <div className="lp-terminal-header">
              <div>
                <div className="lp-eyebrow lp-eyebrow--compact">SOL / USDT · Perp</div>
                <div className="lp-terminal-price">
                  {hasQuote && price != null ? `$${formatPrice(price)}` : "—"}
                  {changePct != null && (
                    <span className={`lp-terminal-change ${changeClass}`}>{formatPct(changePct)}</span>
                  )}
                </div>
              </div>
              <div className="lp-terminal-stats">
                {[
                  { l: 'VPOC', v: '181.40' },
                  { l: 'VAH', v: '184.90' },
                  { l: 'VAL', v: '179.10' },
                  { l: '24h Vol', v: '$2.41B' },
                ].map(({ l, v }) => (
                  <div key={l} className="lp-terminal-stat">
                    <div className="lp-eyebrow lp-eyebrow--compact">{l}</div>
                    <div className="mono lp-terminal-stat-value">{v}</div>
                  </div>
                ))}
              </div>
            </div>
            <MiniChart series={solSeries} />
          </div>
        </div>
      </div>
    </section>
  );
}

// ─── Mini animated SVG chart ──────────────────────────────────────────────────
function MiniChart({ series }: { series: number[] }) {
  const dataSeries = series.length >= 12 ? series : [];

  if (!dataSeries.length) {
    return (
      <svg viewBox="0 0 900 200" preserveAspectRatio="none" className="lp-chart-svg" role="img" aria-label="Waiting for live price chart">
        <rect width="900" height="200" fill="rgba(10,10,10,0.02)" />
        <text x="450" y="104" textAnchor="middle" fill="rgba(10,10,10,0.45)" fontSize="12" fontFamily="JetBrains Mono, monospace">
          Waiting for live SOL candles...
        </text>
      </svg>
    );
  }

  const w = 900, h = 200;
  const min = Math.min(...dataSeries), max = Math.max(...dataSeries);
  const rng = max - min || 1;
  const step = w / (dataSeries.length - 1);
  const pts = dataSeries.map((v, i) => [i * step, h - ((v - min) / rng) * (h - 30) - 15]);
  const path = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const area = `${path} L${w},${h} L0,${h} Z`;

  // EMA
  const ema = dataSeries.map((_, i, a) => {
    const k = Math.max(0, i - 12);
    const sl = a.slice(k, i + 1);
    return sl.reduce((s, v) => s + v, 0) / sl.length;
  });
  const emaPts = ema.map((v, i) => [i * step, h - ((v - min) / rng) * (h - 30) - 15]);
  const emaPath = emaPts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');

  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="lp-chart-svg" role="img" aria-label="Live price chart">
      <defs>
        <linearGradient id="lp-area-fill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="#0a0a0a" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#0a0a0a" stopOpacity="0" />
        </linearGradient>
        <pattern id="lp-grid" width="60" height="40" patternUnits="userSpaceOnUse">
          <path d="M 60 0 L 0 0 0 40" fill="none" stroke="rgba(10,10,10,0.05)" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width={w} height={h} fill="url(#lp-grid)" />
      <path d={area} fill="url(#lp-area-fill)" />
      <path d={emaPath} fill="none" stroke="#8a6a2f" strokeWidth="1.2" strokeDasharray="4 3" opacity="0.7" />
      <path d={path} fill="none" stroke="#0a0a0a" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r="4" fill="#0a0a0a" />
      <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r="9" fill="#0a0a0a" opacity="0.1" />
    </svg>
  );
}

// ─── Terminal Section (01) ────────────────────────────────────────────────────
function TerminalSection({ onNavigate }: SectionProps) {
  return (
    <section className="lp-section" aria-labelledby="terminal-section-heading">
      <div className="lp-wrap">
        <div className="lp-section-head reveal">
          <div>
            <div className="lp-eyebrow lp-eyebrow--section">01 · The Terminal</div>
            <h2 id="terminal-section-heading" className="lp-section-title">
              The tape,<br /><span className="lp-ital">rendered clearly.</span>
            </h2>
          </div>
          <div className="lp-section-kicker">
            A precision-built interface for crypto futures. Price, volume profile, atom
            scores, and live equity share one canvas so decisions happen without UI noise.
          </div>
        </div>

        <div className="lp-feature-grid reveal">
          {[
            { n: '01', title: 'Price & Volume Profile', body: 'Full-resolution OHLCV with VPOC, VAH, VAL and 24h volume overlays. EMA ribbon synced to live feed.' },
            { n: '02', title: 'Atom Scores', body: 'Energy, Structural Pressure and Confirmation displayed as real-time composites with directional arrows.' },
            { n: '03', title: 'Liquidation Heatmap', body: 'Cross-venue liquidation clusters rendered as a heat overlay, refreshed every 15 minutes.' },
            { n: '04', title: 'Live Equity Curve', body: 'Funded account equity and drawdown plotted in real time alongside the strategy PnL trace.' },
            { n: '05', title: 'Order Flow', body: 'Whale prints, open interest delta and funding rate indexed per symbol since last close.' },
            { n: '06', title: 'Multi-Symbol', body: 'BTC, ETH, SOL, BNB, RENDER and more — switch context in one click, state preserved.' },
          ].map(({ n, title, body }) => (
            <div className="lp-feature-cell" key={n}>
              <div className="lp-feature-num">{n}</div>
              <div className="lp-feature-title">{title}</div>
              <div className="lp-feature-body">{body}</div>
            </div>
          ))}
        </div>

        <div className="lp-section-cta reveal">
          <button type="button" className="lp-btn lp-btn--primary lp-btn--arrow" onClick={() => onNavigate?.('terminal')}>
            Open Terminal <ArrowIcon />
          </button>
        </div>
      </div>
    </section>
  );
}

// ─── Proof Section (02 · Numbers) ────────────────────────────────────────────
function ProofSection() {
  const stats = [
    { value: '42', label: 'Active symbols' },
    { value: '60×', label: 'Leverage coverage' },
    { value: '0.4%', label: 'Risk per trade' },
    { value: '164', label: 'Candles per refresh' },
    { value: '15m', label: 'Primary resolution' },
    { value: '~120ms', label: 'Median feed latency' },
  ];

  return (
    <section className="lp-section lp-section--alt" aria-label="Platform statistics">
      <div className="lp-wrap">
        <div className="lp-stats-grid reveal">
          {stats.map(({ value, label }) => (
            <div className="lp-stat-item" key={label}>
              <div className="lp-stat-value mono">{value}</div>
              <div className="lp-stat-label">{label}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// ─── Atoms Section (03) ───────────────────────────────────────────────────────
function AtomsSection() {
  const atoms = [
    {
      n: '01',
      t: 'Energy',
      b: 'Rolling measure of where liquidity is being spent. Surfaces exhaustion, charging and release phases across the tape.',
    },
    {
      n: '02',
      t: 'Structural Pressure',
      b: "Positioning, open interest and long/short imbalance read as net force on the book. Who's trapped, who's still adding.",
    },
    {
      n: '03',
      t: 'Confirmation',
      b: 'Cross-venue agreement between order flow, funding and price action. Filters signals that look clean on one feed but break on the next.',
    },
  ];

  return (
    <section className="lp-section" aria-labelledby="atoms-section-heading">
      <div className="lp-wrap">
        <div className="lp-section-head reveal">
          <div>
            <div className="lp-eyebrow lp-eyebrow--section">02 · What Arkeos Sees</div>
            <h2 id="atoms-section-heading" className="lp-section-title">
              Three atoms.<br />One reading of the book.
            </h2>
          </div>
          <div className="lp-section-kicker">
            We reduce the tape to three orthogonal signals. Together they describe
            where the market is, where it is leaning, and whether that lean is real.
          </div>
        </div>

        <div className="lp-atoms-grid reveal">
          {atoms.map(({ n, t, b }) => (
            <div className="lp-atom-cell" key={n}>
              <div className="lp-atom-number">{n}</div>
              <div className="lp-atom-title">{t}</div>
              <div className="lp-atom-body">{b}</div>
              <div className="lp-atom-more mono">↗ learn more</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// ─── Intelligence Section (04) ────────────────────────────────────────────────
function IntelligenceSection({ onNavigate }: SectionProps) {
  const [typed, setTyped] = useState('');
  const full = 'SOL has been in an energy-charging state for 3 hours. Structural pressure flipped short-heavy at 14:20 UTC but confirmation has not followed — the short side is likely early. Similar setups in the last 40 days resolved upward in 68% of cases.';
  const hasStarted = useRef(false);
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!sectionRef.current) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !hasStarted.current) {
          hasStarted.current = true;
          let i = 0;
          const id = setInterval(() => {
            i++;
            setTyped(full.slice(0, i));
            if (i >= full.length) clearInterval(id);
          }, 18);
        }
      },
      { threshold: 0.3 }
    );
    io.observe(sectionRef.current);
    return () => io.disconnect();
  }, []);

  return (
    <section className="lp-section lp-section--dark" ref={sectionRef} aria-labelledby="intel-section-heading">
      <div className="lp-wrap">
        <div className="lp-section-head reveal">
          <div>
            <div className="lp-eyebrow lp-eyebrow--section lp-eyebrow--dark">03 · Intelligence</div>
            <h2 id="intel-section-heading" className="lp-section-title">
              Ask the terminal<br />what it sees.
            </h2>
          </div>
          <div className="lp-section-kicker">
            Arkeos Intelligence reads the same data you do and writes it back in plain English.
            Summaries, comparisons, explanations — always grounded in timestamped, cited data.
          </div>
        </div>

        <div className="lp-intel-card reveal">
          <div>
            <div className="lp-eyebrow lp-eyebrow--dark lp-eyebrow--intel-meta">
              Live · asked 2 min ago
            </div>
            <div className="lp-intel-question">
              "Summarise SOL this week. What shifted, what didn't?"
            </div>
            <div className="lp-intel-cta-row">
              <button type="button" className="lp-btn lp-btn--light lp-btn--arrow" onClick={() => onNavigate?.('intelligence')}>
                Open Intelligence <ArrowIcon />
              </button>
              <button type="button" className="lp-btn lp-btn--ghost-dark">
                View sample reports
              </button>
            </div>
          </div>

          <div className="lp-intel-chat">
            <div className="lp-chat-bubble lp-chat-bubble--user">Summarise SOL this week.</div>
            <div className="lp-chat-bubble lp-chat-bubble--ai">
              {typed}
              {typed.length < full.length && <span className="lp-cursor" aria-hidden="true" />}
            </div>
            <div className="lp-chat-source mono">
              sources · binance/perps · 164 candles · 14:20 → 17:20 UTC
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

// ─── Ticker ───────────────────────────────────────────────────────────────────
function Ticker({ quotes }: { quotes: Record<string, MarketQuote> }) {
  const items = LANDING_SYMBOLS
    .map((symbol) => quotes[symbol])
    .filter((quote): quote is MarketQuote => Boolean(quote));

  if (!items.length) return null;

  const Row = items.map((it, i) => (
    <span className="lp-ticker-item" key={i}>
      <span className="lp-ticker-sym">{symbolLabel(it.symbol)}</span>
      <span>{formatPrice(it.lastPrice)}</span>
      <span className={it.priceChangePercent >= 0 ? 'lp-up' : 'lp-down'}>{formatPct(it.priceChangePercent)}</span>
      <span className="lp-ticker-dot" />
    </span>
  ));

  return (
    <div className="lp-ticker" aria-hidden="true">
      <div className="lp-ticker-track lp-ticker-track--start-pad">{Row}{Row}</div>
    </div>
  );
}

// ─── Footer ───────────────────────────────────────────────────────────────────
function Footer({ onNavigate, quotes }: FooterProps) {
  const cols = [
    {
      heading: 'Product',
      links: [
        { label: 'Signals', id: 'signals' },
        { label: 'Terminal', id: 'terminal' },
        { label: 'Intelligence', id: 'intelligence' },
        { label: 'Education', id: 'education' },
        { label: 'News', id: 'news' },
        { label: 'API', id: null },
        { label: 'Changelog', id: null },
      ],
    },
    {
      heading: 'Research',
      links: [
        { label: 'The three atoms', id: null },
        { label: 'Weekly read', id: null },
        { label: 'Methodology', id: null },
      ],
    },
    {
      heading: 'Company',
      links: [
        { label: 'About', id: null },
        { label: 'Access', id: 'access' },
        { label: 'Contact', id: null },
        { label: 'Terms', id: null },
      ],
    },
  ];

  return (
    <footer className="lp-footer">
      <Ticker quotes={quotes} />
      <div className="lp-wrap lp-footer-top">
        <div>
          <div className="lp-footer-brand">Arkeos<span className="lp-ital">.</span></div>
          <div className="lp-footer-desc">
            A quantitative terminal for crypto futures, built by researchers for operators.
          </div>
        </div>
        {cols.map((col) => (
          <div className="lp-footer-col" key={col.heading}>
            <h4>{col.heading}</h4>
            {col.links.map(({ label, id }) => (
              id ? (
                <button key={label} type="button" className="lp-footer-link-btn" onClick={() => onNavigate?.(id)}>
                  {label}
                </button>
              ) : (
                <span key={label} className="lp-footer-link-muted">
                  {label}
                </span>
              )
            ))}
          </div>
        ))}
      </div>
      <div className="lp-wrap lp-footer-bottom">
        <span>© Arkeos · ESTD 2024</span>
        <span>Quantitative Futures Research · Binance · Bybit · OKX</span>
        <span>v2.1</span>
      </div>
    </footer>
  );
}

// ─── Landing Page ─────────────────────────────────────────────────────────────
export function Landing() {
  const navigate = useNavigate();
  const [activePage, setActivePage] = useState('landing');
  const quotes = useLandingQuotes(LANDING_SYMBOLS);
  const solSeries = useLandingKlines('SOLUSDT', '5m', 80);
  const solQuote = quotes.SOLUSDT ?? null;

  const handleNavigate = useCallback((page: string) => {
    if (page === 'landing') {
      setActivePage('landing');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (page === 'terminal') {
      navigate('/terminal');
    } else if (page === 'signals') {
      navigate('/signals');
    } else if (page === 'education') {
      navigate('/education');
    } else if (page === 'intelligence') {
      navigate('/intelligence');
    } else if (page === 'news') {
      navigate('/news');
    } else {
      setActivePage(page);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [navigate]);

  useReveal();

  // Access page
  if (activePage === 'access') {
    return (
      <div className="lp-root">
        <Nav activePage={activePage} onNavigate={handleNavigate} />
        <main className="lp-access-page">
          <div className="lp-wrap">
            <div className="lp-eyebrow">Access</div>
            <h1 className="lp-display lp-access-title">
              Invitation only.
            </h1>
            <p className="lp-access-copy">
              Arkeos is currently in closed research beta with a small group of operators.
              A waitlist will open once the terminal and Intelligence are stable in production.
            </p>
          </div>
        </main>
        <Footer onNavigate={handleNavigate} quotes={quotes} />
      </div>
    );
  }

  return (
    <div className="lp-root">
      <Nav activePage={activePage} onNavigate={handleNavigate} />
      <main>
        <HeroSection onNavigate={handleNavigate} solQuote={solQuote} solSeries={solSeries} />
        <TerminalSection onNavigate={handleNavigate} />
        <ProofSection />
        <AtomsSection />
        <IntelligenceSection onNavigate={handleNavigate} />
      </main>
      <Footer onNavigate={handleNavigate} quotes={quotes} />
    </div>
  );
}
