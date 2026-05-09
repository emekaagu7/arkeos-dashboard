import { useState, useEffect, useMemo } from "react";
import { AtomLineChart }  from "../components/AtomLineChart";
import { AtomRadar }      from "../components/AtomRadar";
import { EquityCurve }    from "../components/EquityCurve";
import { HeroPricePanel } from "../components/HeroPricePanel";
import { RegimeBadge }    from "../components/RegimeBadge";
import { TradesTable }    from "../components/TradesTable";
import { TerminalPageGuide } from "../components/TerminalPageGuide";
import { ViewControls }   from "../components/ViewControls";
import { useSnapshot }    from "../hooks/useSnapshot";
import { useTerminal }    from "../context/TerminalContext";
import { useArkeosStore } from "../store/useArkeosStore";
import { buildDeepViewAskPacket } from "../lib/askArkeosContext";
import type { AtomMode }  from "../types/snapshot";

export function SymbolDeepView() {
  /* ── Shared terminal state ────────────────────────────────────────── */
  const {
    symbol,
    portfolio,
    portfolioLoading,
    portfolioError,
    refreshPortfolio,
    setAskPagePacket,
  } = useTerminal();

  /* ── Local page state ─────────────────────────────────────────────── */
  const [interval, setInterval] = useState("15m");
  const [atomMode, setAtomMode] = useState<AtomMode>("aligned_15m_series");

  /* ── Snapshot data ────────────────────────────────────────────────── */
  const {
    snapshot,
    loading: snapLoading,
    error:   snapError,
    reload:  reloadSnapshot,
  } = useSnapshot(symbol, interval);

  /* ── Push last_update into global store for header status dot ─────── */
  const setLastUpdate = useArkeosStore((s) => s.setLastUpdate);
  useEffect(() => {
    setLastUpdate(snapshot?.state_card?.last_update ?? null);
  }, [snapshot, setLastUpdate]);

  const askPacket = useMemo(
    () =>
      buildDeepViewAskPacket({
        route: "/terminal/deep-view",
        symbol,
        interval,
        snapshot,
        portfolio,
      }),
    [interval, portfolio, snapshot, symbol]
  );

  useEffect(() => {
    setAskPagePacket(askPacket);
    return () => setAskPagePacket(null);
  }, [askPacket, setAskPagePacket]);

  /* ── Unified refresh ──────────────────────────────────────────────── */
  function handleRefresh() {
    reloadSnapshot();
    refreshPortfolio();
  }

  const loading = snapLoading || portfolioLoading;

  /* ── Skeleton ─────────────────────────────────────────────────────── */
  if (!snapshot && snapLoading) {
    return (
      <div className="t-page">
        <div className="t-page-body">
          <div className="t-dv-skeleton">
            <div className="skeleton t-dv-skeleton__chart" />
            <div className="t-dv-skeleton__right">
              <div className="skeleton t-dv-skeleton__atom-line" />
              <div className="skeleton t-dv-skeleton__atom-line" />
              <div className="skeleton t-dv-skeleton__atom-line" />
            </div>
          </div>
          <div className="t-dv-skeleton t-dv-skeleton--bottom">
            <div className="skeleton t-dv-skeleton__equity" />
            <div className="t-dv-skeleton__right">
              <div className="skeleton t-dv-skeleton__radar" />
              <div className="skeleton t-dv-skeleton__regime" />
            </div>
          </div>
          <div className="skeleton t-dv-skeleton__trades" />
        </div>
      </div>
    );
  }

  /* ── Errors ───────────────────────────────────────────────────────── */
  const hasError = Boolean(snapError || portfolioError);

  return (
    <div className="t-page">
      <div className="t-page-body">

        {hasError && (
          <div className="t-alert">
            {snapError      && <div>Snapshot: {snapError}</div>}
            {portfolioError && <div>Portfolio: {portfolioError}</div>}
          </div>
        )}

        <TerminalPageGuide
          eyebrow="Terminal / Deep View"
          title="Price, value, energy, and confirmation in one place"
          summary="Deep View is the primary evidence room for the selected symbol. It combines the EMA trigger, volume-profile location, HMM/RV energy state, structural pressure, confirmation atoms, and trade overlays."
          inspect={[
            { label: "Location", text: "Check whether price is inside value, near VAH/VAL/VPOC, or accepted outside value." },
            { label: "Energy", text: "Use HMM and RV to see whether the market has enough movement potential for a full trade." },
            { label: "Confirmation", text: "Compare confirmation atoms with the EMA direction before trusting the trigger." },
          ]}
          avoid={[
            { label: "EMA alone", text: "An EMA flip is a trigger, not the full thesis. Context decides whether it is clean or conflicted." },
            { label: "One atom alone", text: "Energy, value location, and confirmation answer different questions. None should be treated as a full signal alone." },
          ]}
        />

        {/* ── Controls bar ─────────────────────────────────────────── */}
        <div className="t-controls-bar">
          <ViewControls
            interval={interval}
            onIntervalChange={setInterval}
            atomMode={atomMode}
            onAtomModeChange={setAtomMode}
          />
          <button
            type="button"
            className="t-toggle-btn t-toggle-btn--ghost"
            onClick={handleRefresh}
            disabled={loading}
            style={{ marginLeft: "auto" }}
          >
            {loading ? "Loading…" : "Refresh"}
          </button>
        </div>

        {snapshot && (
          <>
            {/* ────────────────────────────────────────────────────────
                TOP ROW: Price chart (60%) | Atom time-series (40%)
            ──────────────────────────────────────────────────────── */}
            <div className="t-dv-top">
              {/* Price chart */}
              <div style={{ minWidth: 0 }}>
                <HeroPricePanel
                  pricePanel={snapshot.price_panel}
                  overlays={snapshot.trade_overlays}
                />
              </div>

              {/* Right column — three atom time-series, full height */}
              <div className="t-dv-atom-stack">
                <AtomLineChart
                  title="Energy"
                  panel={snapshot.atom_panels.energy}
                  atomMode={atomMode}
                  stateCard={snapshot.state_card}
                />
                <AtomLineChart
                  title="Structural Pressure"
                  panel={snapshot.atom_panels.positioning}
                  atomMode={atomMode}
                  stateCard={snapshot.state_card}
                />
                <AtomLineChart
                  title="Confirmation"
                  panel={snapshot.atom_panels.confirmation}
                  atomMode={atomMode}
                  stateCard={snapshot.state_card}
                />
              </div>
            </div>

            {/* ────────────────────────────────────────────────────────
                BOTTOM ROW: Equity curve (68%) | Radar + regime (32%)
            ──────────────────────────────────────────────────────── */}
            <div className="t-dv-bottom">
              {/* Equity curve — left column */}
              <EquityCurve
                portfolio={portfolio}
                loading={portfolioLoading}
                error={portfolioError}
              />

              {/* Radar + regime beside equity */}
              <div className="t-dv-radar-stack">
                <AtomRadar stateCard={snapshot.state_card} />
                <RegimeBadge stateCard={snapshot.state_card} />
              </div>
            </div>

            {/* ────────────────────────────────────────────────────────
                TRADE LOG — full width footer
            ──────────────────────────────────────────────────────── */}
            <TradesTable trades={portfolio?.trades ?? []} />
          </>
        )}
      </div>
    </div>
  );
}
