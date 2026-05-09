import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowUpRight, BookOpen, BrainCircuit, Compass, LineChart, RadioTower, ShieldCheck, Sparkles } from "lucide-react";
import { AskArkeosHelper } from "../components/AskArkeosHelper";
import "../styles/landing.css";
import "../styles/platform.css";

type EduSection = "overview" | "atoms" | "signals" | "deep-view" | "fundamentals" | "pmm" | "glossary";

const sections: Array<{ id: EduSection; title: string; helper: string }> = [
  { id: "overview", title: "Start Here", helper: "Why Arkeos exists" },
  { id: "atoms", title: "Six Atoms", helper: "The market instruments" },
  { id: "signals", title: "Signals", helper: "How to inspect entries" },
  { id: "deep-view", title: "Deep View", helper: "Price, VP, EMA, RV" },
  { id: "fundamentals", title: "Fundamentals", helper: "Liq, whales, OI, CVD" },
  { id: "pmm", title: "PMM & Intelligence", helper: "Research vs execution" },
  { id: "glossary", title: "Glossary", helper: "Terms and refreshers" },
];

const atoms = [
  ["Energy", "Realized Volatility / RV", "Is there enough movement here to care?", "Energy tells us whether a move is available. It does not tell us direction by itself."],
  ["Regime", "HMM", "Is the market trending, ranging, or transitioning?", "The same EMA flip behaves differently in trend, range, and transition states."],
  ["Location", "Volume Profile", "Where are we relative to value?", "VAH, VAL, and VPOC are reaction zones. A signal near value is not the same as a signal in open air."],
  ["Flow", "Market Orders / CVD", "Who is pressing right now?", "Aggressive buyers and sellers reveal whether the signal has real participation behind it."],
  ["Positioning", "Whale Order Book", "Where is large passive capital defending or fading?", "Walls matter when they persist, defend, or fail. Static size alone is not enough."],
  ["Leverage", "Liquidation Heatmap", "Where can forced liquidations accelerate price?", "Liquidation shelves can act as magnets before touch and reaction zones after touch."],
] as const;

function ScreenshotPlaceholder({ title, text }: { title: string; text: string }) {
  return (
    <div className="education-screenshot-placeholder">
      <strong>{title}</strong>
      <span>{text}</span>
    </div>
  );
}

function EducationNav() {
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
              className={`lp-nav-link${link.id === "education" ? " active" : ""}`}
              aria-current={link.id === "education" ? "page" : undefined}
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
            Open Terminal <ArrowUpRight size={12} />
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
            Open Terminal <ArrowUpRight size={12} />
          </button>
        </div>
      )}
    </header>
  );
}

function OverviewSection() {
  return (
    <>
      <section className="education-hero education-hero--compact">
        <div>
          <span className="platform-kicker">Learn Arkeos</span>
          <h1>The market is doing six things at once.</h1>
          <p>
            Arkeos exists because a single signal cannot understand energy, regime, value, flow,
            institutional positioning, and leverage topology at the same time. This guide teaches users how
            to read those instruments without getting lost.
          </p>
          <div className="platform-hero-actions">
            <Link to="/signals">View Signals</Link>
            <Link to="/terminal/deep-view">Open Terminal</Link>
          </div>
        </div>
      </section>

      <section className="platform-two-col">
        <div className="platform-panel platform-panel--light">
          <div className="platform-panel-head">
            <div>
              <span className="platform-kicker">Core idea</span>
              <h2>Signals need context</h2>
              <p>
                A trade is stronger when independent market dimensions agree. A trade is weaker when the
                trigger fires into structural conflict.
              </p>
            </div>
            <Sparkles size={22} />
          </div>
          <div className="platform-step-list">
            <div><strong>1. Signal fires.</strong><span>The strategy creates the decision object.</span></div>
            <div><strong>2. Context is inspected.</strong><span>Energy, value, flow, liquidation, and whale structure are checked.</span></div>
            <div><strong>3. PMM monitors.</strong><span>The system tracks whether the thesis remains alive after entry.</span></div>
            <div><strong>4. Research improves it.</strong><span>Repeated patterns are validated before becoming policy.</span></div>
          </div>
        </div>
        <div className="platform-panel platform-panel--light">
          <div className="platform-panel-head">
            <div>
              <span className="platform-kicker">Eventual education build</span>
              <h2>From learner to operator</h2>
              <p>Each section will eventually include screenshots, annotated examples, and guided reviews of real trades.</p>
            </div>
            <BookOpen size={22} />
          </div>
          <div className="education-screenshot-grid">
            <ScreenshotPlaceholder title="Terminal screenshots" text="Annotated Deep View, heatmap, whale flow, OI, and Strategy examples." />
            <ScreenshotPlaceholder title="Trade case studies" text="Winning and losing signal episodes explained pre-entry, in-trade, and post-exit." />
          </div>
        </div>
      </section>
    </>
  );
}

function AtomsSection() {
  return (
    <section className="platform-panel platform-panel--light">
      <div className="platform-panel-head">
        <div>
          <span className="platform-kicker">Confluence Atom Theory</span>
          <h2>The six instruments</h2>
          <p>Each atom answers a different question. The user should learn what each one can and cannot say.</p>
        </div>
        <Compass size={22} />
      </div>
      <div className="education-atom-grid">
        {atoms.map(([title, instrument, question, lesson]) => (
          <article className="education-atom-card" key={title}>
            <span>{title}</span>
            <h3>{instrument}</h3>
            <strong>{question}</strong>
            <p>{lesson}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

function SignalsLesson() {
  return (
    <section className="platform-panel platform-panel--light">
      <div className="platform-panel-head">
        <div>
          <span className="platform-kicker">Signal inspection</span>
          <h2>Start with the decision object</h2>
          <p>Signals show what the bot is trading or considering. A user should read the thesis first, then inspect evidence.</p>
        </div>
        <RadioTower size={22} />
      </div>
      <div className="platform-step-list">
        <div><strong>Read the signal.</strong><span>Symbol, direction, strategy, grade, status, entry, TP, and SL.</span></div>
        <div><strong>Check support.</strong><span>What agrees with the trade direction: energy, flow, VP, liquidations, whale pressure?</span></div>
        <div><strong>Check conflict.</strong><span>What fights the signal: reaction zones, weak RV, absorption, hostile flow?</span></div>
        <div><strong>Open evidence.</strong><span>Deep View and Fundamentals are the next stop, not a random chart hunt.</span></div>
      </div>
    </section>
  );
}

function DeepViewLesson() {
  return (
    <section className="platform-panel platform-panel--light">
      <div className="platform-panel-head">
        <div>
          <span className="platform-kicker">Terminal education</span>
          <h2>Deep View: trigger plus structure</h2>
          <p>Deep View shows the EMA trigger, price path, volume profile, HMM/RV, atom panels, and trade overlays.</p>
        </div>
        <LineChart size={22} />
      </div>
      <div className="education-screenshot-grid">
        <ScreenshotPlaceholder title="Price + Volume Profile" text="Future screenshot: explain EMA flip, VAH, VAL, VPOC, and trade overlays." />
        <ScreenshotPlaceholder title="Atom panels" text="Future screenshot: explain Energy, Structural Pressure, and Confirmation panels." />
      </div>
    </section>
  );
}

function FundamentalsLesson() {
  return (
    <section className="platform-panel platform-panel--light">
      <div className="platform-panel-head">
        <div>
          <span className="platform-kicker">Terminal education</span>
          <h2>Fundamentals: market forces under price</h2>
          <p>Fundamentals explains liquidation shelves, whale market orders, passive walls, OI, long/short ratios, and CVD.</p>
        </div>
        <Compass size={22} />
      </div>
      <div className="education-screenshot-grid">
        <ScreenshotPlaceholder title="Liquidation Heatmap" text="Future screenshot: explain shelf magnets, touch/reject, and continuation risk." />
        <ScreenshotPlaceholder title="Whale Orderflow" text="Future screenshot: explain market buys/sells, defended walls, spoofing, and absorption." />
        <ScreenshotPlaceholder title="OI / CVD" text="Future screenshot: explain leverage building, unwinding, and flow divergence." />
      </div>
    </section>
  );
}

function PmmLesson() {
  return (
    <section className="platform-panel platform-panel--light">
      <div className="platform-panel-head">
        <div>
          <span className="platform-kicker">Brain vs execution</span>
          <h2>PMM, Intelligence, and research are different</h2>
          <p>Arkeos separates observation, research, and execution so noisy ideas do not become dangerous rules too early.</p>
        </div>
        <BrainCircuit size={22} />
      </div>
      <div className="education-rules">
        <p><strong>Intelligence explains.</strong> It summarizes context, events, and active trade narratives.</p>
        <p><strong>Research validates.</strong> It tests repeated patterns across backtests and live data.</p>
        <p><strong>PMM executes only after validation.</strong> It should not act on one-off dashboard impressions.</p>
        <p><strong>Ask Arkeos guides.</strong> It helps the user understand the page and evidence, not bypass risk.</p>
      </div>
    </section>
  );
}

function GlossarySection() {
  return (
    <section className="platform-panel platform-panel--light">
      <div className="platform-panel-head">
        <div>
          <span className="platform-kicker">Glossary</span>
          <h2>Fast refreshers</h2>
          <p>Short definitions for terms a new user sees across the platform.</p>
        </div>
        <ShieldCheck size={22} />
      </div>
      <div className="education-atom-grid">
        {[
          ["VAH / VAL", "Value Area High and Low. Reaction zones around accepted value."],
          ["VPOC", "Volume Point of Control. The volume anchor and contested fair-value magnet."],
          ["RV", "Realized volatility. Measures movement energy, not direction."],
          ["HMM", "Hidden Markov Model. Classifies market regime as trend, range, or transition."],
          ["CVD", "Cumulative volume delta. Tracks aggressive buy/sell pressure."],
          ["PMM", "Position Management Module. The trade manager, separate from research commentary."],
        ].map(([term, definition]) => (
          <article className="education-atom-card" key={term}>
            <span>Term</span>
            <h3>{term}</h3>
            <p>{definition}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

function renderSection(section: EduSection) {
  if (section === "overview") return <OverviewSection />;
  if (section === "atoms") return <AtomsSection />;
  if (section === "signals") return <SignalsLesson />;
  if (section === "deep-view") return <DeepViewLesson />;
  if (section === "fundamentals") return <FundamentalsLesson />;
  if (section === "pmm") return <PmmLesson />;
  return <GlossarySection />;
}

export function Education() {
  const [active, setActive] = useState<EduSection>("overview");

  return (
    <main className="platform-page platform-page--light platform-page--with-lp-nav">
      <EducationNav />
      <div className="platform-workspace">
        <aside className="platform-sidebar">
          <span className="platform-kicker">Education guide</span>
          <h2 className="platform-sidebar-title">Learn the system</h2>
          <nav className="platform-sidebar-nav" aria-label="Education sections">
            {sections.map((section) => (
              <button
                key={section.id}
                type="button"
                className={`platform-sidebar-button${active === section.id ? " platform-sidebar-button--active" : ""}`}
                onClick={() => setActive(section.id)}
              >
                <strong>{section.title}</strong>
                <span>{section.helper}</span>
              </button>
            ))}
          </nav>
        </aside>
        <div className="platform-content-stack">{renderSection(active)}</div>
      </div>
      <AskArkeosHelper mode="education" />
    </main>
  );
}
