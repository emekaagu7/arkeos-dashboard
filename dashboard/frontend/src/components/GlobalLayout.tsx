import { useState, useCallback, useMemo } from "react";
import { NavLink, Outlet, Link, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  BarChart2,
  ShieldAlert,
  TrendingUp,
  ArrowLeft,
} from "lucide-react";
import { AskArkeosHelper } from "./AskArkeosHelper";
import { TerminalContext } from "../context/TerminalContext";
import { useArkeosStore } from "../store/useArkeosStore";
import { useSymbols } from "../hooks/useSymbols";
import { usePortfolio } from "../hooks/usePortfolio";
import { usePulse } from "../hooks/usePulse";
import { buildTerminalAskPacket } from "../lib/askArkeosContext";
import { LOGO_PUBLIC_URLS, BRAND_NAME } from "../lib/brand";
import type { AskArkeosContextPacket } from "../types/askArkeos";
import markSvg from "../assets/arkeos-mark.svg";
import "../styles/terminal.css";

/* ── Nav item definitions ───────────────────────────────────────── */
const NAV_ITEMS = [
  { to: "/terminal/deep-view",    label: "Deep View",    Icon: LayoutDashboard },
  { to: "/terminal/fundamentals", label: "Fundamentals", Icon: BarChart2       },
  { to: "/terminal/risk",         label: "Risk",         Icon: ShieldAlert      },
  { to: "/terminal/strategy",     label: "Strategy",     Icon: TrendingUp       },
] as const;

/* ── Brand logo with fallback chain ────────────────────────────── */
function BrandLogo() {
  const [idx, setIdx] = useState(0);
  const useMark = idx >= LOGO_PUBLIC_URLS.length;
  return (
    <div className="t-brand-logo">
      <img
        src={useMark ? markSvg : LOGO_PUBLIC_URLS[idx]}
        alt={BRAND_NAME}
        onError={() => setIdx((i) => Math.min(i + 1, LOGO_PUBLIC_URLS.length))}
      />
    </div>
  );
}

/* ── KPI card in header ─────────────────────────────────────────── */
function KpiCard({
  label,
  value,
  variant = "default",
}: {
  label: string;
  value: string;
  variant?: "default" | "up" | "down" | "muted";
}) {
  return (
    <div className="t-kpi-card">
      <span className="t-kpi-label">{label}</span>
      <span className={`t-kpi-value t-kpi-value--${variant}`}>{value}</span>
    </div>
  );
}

/* ── Status dot based on WS connection ────────────────────────── */
function StatusDot() {
  const wsStatus = useArkeosStore((s) => s.wsStatus);
  const lastUpdate = useArkeosStore((s) => s.lastUpdate);

  const dotClass =
    wsStatus === "connected"
      ? "t-status-dot t-status-dot--live"
      : wsStatus === "connecting"
      ? "t-status-dot t-status-dot--stale"
      : "t-status-dot t-status-dot--offline";

  const timeStr = lastUpdate
    ? (() => {
        const d = new Date(lastUpdate);
        if (Number.isNaN(d.getTime())) return lastUpdate;
        return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")} UTC`;
      })()
    : "—";

  return (
    <>
      <span className={dotClass} title={wsStatus} />
      <span className="t-header-meta">{timeStr}</span>
    </>
  );
}

/* ── Global Layout ──────────────────────────────────────────────── */
export function GlobalLayout() {
  const [railPinned, setRailPinned] = useState(false);
  const [askPagePacket, setAskPagePacket] = useState<AskArkeosContextPacket | null>(null);
  const navigate = useNavigate();
  const location = useLocation();

  /* ── Live WebSocket pulse ── */
  usePulse();

  /* ── Data ── */
  const { symbols, loading: symLoading } = useSymbols();
  const {
    portfolio,
    loading: portfolioLoading,
    error: portfolioError,
    reload: refreshPortfolio,
  } = usePortfolio();

  /* Stable symbol state — shared via context so all pages sync */
  const [symbol, setSymbol] = useState("SOLUSDT");

  /* Effective symbol list — fall back to seed while loading */
  const effectiveSymbols = symbols.length > 0 ? symbols : ["SOLUSDT"];

  /* ── KPI helpers ── */
  const pnl = portfolio?.pnl_usd ?? null;
  const wr  = portfolio?.win_rate ?? null;
  const eq  = portfolio?.equity ?? null;
  const tot = portfolio?.total_trades ?? null;

  const pnlVariant = pnl == null ? "muted" : pnl >= 0 ? "up" : "down";
  const wrVariant  = wr  == null ? "muted" : wr  >= 50 ? "up" : "down";

  /* ── Memo of context value — only changes when deps change ── */
  const handleRefreshPortfolio = useCallback(() => {
    refreshPortfolio();
  }, [refreshPortfolio]);

  const askPacket = useMemo(
    () =>
      buildTerminalAskPacket({
        route: location.pathname,
        symbol,
        portfolio,
      }),
    [location.pathname, portfolio, symbol]
  );

  return (
    <TerminalContext.Provider
      value={{
        symbol,
        setSymbol,
        symbols: effectiveSymbols,
        portfolio,
        portfolioLoading,
        portfolioError,
        refreshPortfolio: handleRefreshPortfolio,
        askPagePacket,
        setAskPagePacket,
      }}
    >
      <div className="t-shell">
        {/* ──────────────────────────────────────────── TOP HEADER */}
        <header className="t-header">
          {/* Brand */}
          <Link to="/" className="t-brand" aria-label="Arkeos home">
            <BrandLogo />
            <span className="t-brand-name">
              {BRAND_NAME}
              <span className="t-brand-dot">.</span>
            </span>
          </Link>

          {/* Page nav tabs */}
          <nav className="t-header-nav" aria-label="Terminal pages">
            {NAV_ITEMS.map(({ to, label, Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `t-nav-tab${isActive ? " t-nav-tab--active" : ""}`
                }
              >
                <Icon size={13} />
                {label}
              </NavLink>
            ))}
          </nav>

          {/* Symbol tabs */}
          <nav className="t-symbol-tabs" aria-label="Symbols">
            {symLoading && effectiveSymbols.length === 1 && (
              <div className="skeleton" style={{ width: 200, height: 28, borderRadius: 6 }} />
            )}
            {effectiveSymbols.map((sym) => (
              <button
                key={sym}
                type="button"
                className={`t-symbol-tab${sym === symbol ? " t-symbol-tab--active" : ""}`}
                onClick={() => setSymbol(sym)}
              >
                {sym.replace("USDT", "")}
              </button>
            ))}
          </nav>

          {/* KPI strip */}
          <div className="t-kpi-strip">
            {portfolioLoading && portfolio == null ? (
              <>
                <div className="skeleton" style={{ width: 72, height: 38, borderRadius: 6 }} />
                <div className="skeleton" style={{ width: 72, height: 38, borderRadius: 6 }} />
                <div className="skeleton" style={{ width: 72, height: 38, borderRadius: 6 }} />
                <div className="skeleton" style={{ width: 72, height: 38, borderRadius: 6 }} />
              </>
            ) : (
              <>
                <KpiCard
                  label="Trades"
                  value={tot == null ? "—" : String(tot)}
                />
                <KpiCard
                  label="Win Rate"
                  value={wr == null ? "—" : `${wr.toFixed(1)}%`}
                  variant={wrVariant}
                />
                <KpiCard
                  label="PnL USD"
                  value={pnl == null ? "—" : `${pnl >= 0 ? "+" : ""}${pnl.toFixed(2)}`}
                  variant={pnlVariant}
                />
                <KpiCard
                  label="Equity"
                  value={eq == null ? "—" : `$${eq.toFixed(2)}`}
                />
              </>
            )}
          </div>

          {/* Status + back */}
          <div className="t-header-right">
            <StatusDot />
            <button
              type="button"
              className="t-back-btn"
              onClick={() => navigate("/")}
              title="Back to Home"
            >
              <ArrowLeft size={12} />
              Home
            </button>
          </div>
        </header>

        {/* ──────────────────────────────────────────── BODY */}
        <div className="t-body">
          {/* Icon rail */}
          <aside
            className={`t-rail${railPinned ? " t-rail--pinned" : ""}`}
            aria-label="Terminal navigation"
          >
            {NAV_ITEMS.map(({ to, label, Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `t-rail-item${isActive ? " t-rail-item--active" : ""}`
                }
                title={label}
              >
                <span className="t-rail-icon"><Icon size={18} /></span>
                <span className="t-rail-label">{label}</span>
              </NavLink>
            ))}

            <div className="t-rail-spacer" />

            {/* Pin/unpin toggle */}
            <button
              type="button"
              className="t-rail-item"
              onClick={() => setRailPinned((p) => !p)}
              title={railPinned ? "Collapse sidebar" : "Pin sidebar"}
              style={{ justifyContent: "flex-start" }}
            >
              <span className="t-rail-icon">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  {railPinned
                    ? <><polyline points="15 18 9 12 15 6" /></>
                    : <><polyline points="9 18 15 12 9 6" /></>
                  }
                </svg>
              </span>
              <span className="t-rail-label">{railPinned ? "Collapse" : "Expand"}</span>
            </button>

            {/* Back to Home at bottom */}
            <div className="t-rail-back">
              <NavLink
                to="/"
                className="t-rail-item"
                title="Back to Home"
              >
                <span className="t-rail-icon"><ArrowLeft size={18} /></span>
                <span className="t-rail-label">Back to Home</span>
              </NavLink>
            </div>
          </aside>

          {/* Page content */}
          <main className="t-content">
            <Outlet />
          </main>
          <AskArkeosHelper mode="terminal" contextPacket={askPagePacket ?? askPacket} />
        </div>
      </div>
    </TerminalContext.Provider>
  );
}
