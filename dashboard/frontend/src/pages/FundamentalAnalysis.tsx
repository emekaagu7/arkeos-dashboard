/**
 * FundamentalAnalysis — Sprint 3A
 *
 * Layout:
 *   ① Tab bar + live indicator
 *   ② Tab content: Heatmap | Orderflow | OI | CVD Flow
 *   ③ Heatmap only: chart first, then LSRatioPanel at bottom + “How to use” one-liners
 */
import { useEffect, useMemo, useState } from "react";
import { LiquidationHeatmapChart } from "../components/fundamentals/LiquidationHeatmapChart";
import { WhaleOrderflowChart }     from "../components/fundamentals/WhaleOrderflowChart";
import { LSRatioPanel }            from "../components/fundamentals/LSRatioPanel";
import { OIAnalysisPanel }         from "../components/fundamentals/OIAnalysisPanel";
import { CvdFlowPage }                     from "../components/fundamentals/CvdFlowPage";
import { LiquidationHeatmapPageGuide }   from "../components/fundamentals/LiquidationHeatmapPageGuide";
import { TerminalPageGuide }       from "../components/TerminalPageGuide";
import { useFundamentals }         from "../hooks/useFundamentals";
import { useTerminal }             from "../context/TerminalContext";
import { buildFundamentalsAskPacket } from "../lib/askArkeosContext";

type FundaTab = "heatmap" | "orderflow" | "oi" | "cvdflow";

const TABS: Array<{ id: FundaTab; label: string }> = [
  { id: "heatmap",   label: "Liquidation Heatmap" },
  { id: "orderflow", label: "Whale Orderflow" },
  { id: "oi",        label: "OI Analysis" },
  { id: "cvdflow",   label: "CVD Flow" },
];

export function FundamentalAnalysis() {
  const [activeTab, setActiveTab] = useState<FundaTab>("heatmap");

  const { symbol, setAskPagePacket } = useTerminal();
  const { heatmap, orderflow, tradeOverlays, loading, error } = useFundamentals(symbol);

  const askPacket = useMemo(
    () =>
      buildFundamentalsAskPacket({
        route: "/terminal/fundamentals",
        symbol,
        activeTab,
        heatmap,
        orderflow,
      }),
    [activeTab, heatmap, orderflow, symbol]
  );

  useEffect(() => {
    setAskPagePacket(askPacket);
    return () => setAskPagePacket(null);
  }, [askPacket, setAskPagePacket]);

  const lsData = heatmap
    ? {
        global_long_ratio:  heatmap.long_ratio,
        global_short_ratio: heatmap.short_ratio,
        top_long_ratio:     heatmap.top_long_ratio,
        top_short_ratio:    heatmap.top_short_ratio,
        ls_divergence:      heatmap.ls_divergence,
        oi_trend:           heatmap.oi_trend,
        oi_usd_B:           heatmap.oi_usd != null ? heatmap.oi_usd / 1e9 : null,
        heat_density:       heatmap.magnet_score,
        in_play_count:      heatmap.in_play_count,
        net_pull_usd:       heatmap.net_pull,
        upward_pull_usd:    heatmap.upward_pull,
        downward_pull_usd:  heatmap.downward_pull,
        forced_liq_long:    null,
        forced_liq_short:   null,
      }
    : null;

  return (
    <div className="t-page">

      {/* ══ ① Tab control strip ════════════════════════════════════ */}
      <div className="t-tab-strip">
        <div className="t-toggle-group">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`t-toggle-btn${activeTab === t.id ? " t-toggle-btn--active" : ""}`}
              onClick={() => setActiveTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>

        <span
          className="t-tab-strip-status"
          style={{ color: loading ? "var(--t-amber)" : "var(--t-green)" }}
        >
          {loading ? "LOADING" : "LIVE"} · {symbol}
        </span>
      </div>

      <div className="t-page-body">
        {error && <div className="t-alert">{error}</div>}

        <TerminalPageGuide
          eyebrow="Terminal / Fundamentals"
          title="Microstructure context behind the signal"
          summary="Fundamentals translates liquidation topology, whale market orders, order-book walls, open interest, long/short ratios, and CVD into the market forces sitting behind price."
          inspect={[
            { label: "Liquidation shelves", text: "Look for nearby forced-liquidation clusters that can act as magnets before touch and reaction zones after touch." },
            { label: "Whale pressure", text: "Check whether large market orders and passive walls support, resist, or absorb the active move." },
            { label: "OI and CVD", text: "See whether leverage and aggressive flow are building with price or diverging from it." },
          ]}
          avoid={[
            { label: "Static walls", text: "A large bid or ask is not automatically support or resistance. Persistence, defense, and failure matter." },
            { label: "One liquidation line", text: "A shelf can be magnet, target, or reversal zone depending on path, flow, and acceptance after touch." },
          ]}
        />

        {/* ══ ② Tab content ════════════════════════════════════════ */}
        {activeTab === "heatmap" && (
          <LiquidationHeatmapChart data={heatmap} loading={loading} trades={tradeOverlays} symbol={symbol} />
        )}
        {activeTab === "orderflow" && (
          <WhaleOrderflowChart data={orderflow} loading={loading} trades={tradeOverlays} symbol={symbol} />
        )}
        {activeTab === "oi" && (
          <OIAnalysisPanel data={heatmap} loading={loading} />
        )}
        {activeTab === "cvdflow" && (
          <CvdFlowPage
            candles={orderflow?.candles ?? []}
            momentum={orderflow?.momentum_stack ?? null}
            trajectory={orderflow?.trajectory ?? null}
            acceleration={orderflow?.acceleration ?? null}
            loading={loading}
          />
        )}

        {/* ══ ③ Heatmap: L/S strip at bottom + page guide ═══════════ */}
        {activeTab === "heatmap" && (
          <>
            <div style={{
              marginTop:    16,
              background:   "rgba(10,10,10,0.96)",
              border:       "1px solid rgba(255,255,255,0.10)",
              borderRadius: "var(--t-radius)",
              boxShadow:    "0 2px 12px rgba(0,0,0,0.4)",
            }}>
              <LSRatioPanel data={lsData} orderflowData={orderflow} />
            </div>
            <LiquidationHeatmapPageGuide />
          </>
        )}
      </div>
    </div>
  );
}
