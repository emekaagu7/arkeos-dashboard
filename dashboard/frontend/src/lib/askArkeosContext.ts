import type { ActivePosition } from "./api";
import type { HeatmapData, OrderflowData } from "../hooks/useFundamentals";
import type { AskArkeosContextItem, AskArkeosContextPacket } from "../types/askArkeos";
import type { IntelligenceEvent, IntelligenceSnapshot } from "../types/intelligence";
import type { PortfolioPayload, PortfolioTrade } from "../types/portfolio";
import type { SymbolSnapshot } from "../types/snapshot";

function nowIso(): string {
  return new Date().toISOString();
}

function fmtPct(v: unknown, digits = 1): string {
  const n = Number(v);
  if (!Number.isFinite(n)) return "-";
  return `${n >= 0 ? "+" : ""}${n.toFixed(digits)}%`;
}

function fmtUsd(v: unknown): string {
  const n = Number(v);
  if (!Number.isFinite(n)) return "-";
  return `${n >= 0 ? "+" : ""}$${n.toFixed(2)}`;
}

function fmtNum(v: unknown, digits = 2): string {
  const n = Number(v);
  if (!Number.isFinite(n)) return "-";
  return n.toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function clean(v: unknown): string {
  return String(v ?? "-")
    .replace(/_/g, " ")
    .replace(/\|/g, " / ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase()
    .replace(/\b\w/g, (m) => m.toUpperCase());
}

function symbolShort(symbol?: string | null): string {
  return String(symbol || "-").replace("USDT", "");
}

function freshnessFromIntelligence(snapshot?: IntelligenceSnapshot): AskArkeosContextPacket["freshness"] {
  const f = snapshot?.freshness;
  if (!f) return [{ label: "Intelligence snapshot", status: "UNKNOWN" }];
  return [
    {
      label: "Intelligence snapshot",
      status: f.status || "UNKNOWN",
      age_minutes: f.age_minutes ?? null,
    },
    {
      label: "Active state",
      status: f.active_state_age_minutes == null ? "UNKNOWN" : f.active_state_age_minutes <= (f.stale_after_minutes ?? 10) ? "FRESH" : "STALE",
      age_minutes: f.active_state_age_minutes ?? null,
    },
  ];
}

function latestSymbols(positions: ActivePosition[], trades: PortfolioTrade[]): string[] {
  const seen = new Set<string>();
  positions.forEach((p) => p.symbol && seen.add(p.symbol));
  trades.slice(0, 5).forEach((t) => t.symbol && seen.add(t.symbol));
  return [...seen];
}

function firstActiveContext(position?: ActivePosition): AskArkeosContextItem[] {
  if (!position) return [];
  const ctx = position.entry_context || {};
  return [
    { label: "Active signal", value: `${symbolShort(position.symbol)} ${clean(position.side)}`, tone: "watch" },
    { label: "Current ROE", value: fmtPct(position.unrealized_roe_pct), tone: Number(position.unrealized_roe_pct) >= 0 ? "good" : "bad" },
    { label: "Max ROE", value: fmtPct(position.max_roe_pct), tone: "neutral" },
    { label: "Entry VP", value: clean(ctx.vp_context || ctx.deep_vp_context), tone: "neutral" },
    { label: "Entry VA", value: clean(ctx.va_position || ctx.deep_va_position), tone: "neutral" },
  ];
}

export function buildSignalsAskPacket(args: {
  route: string;
  selectedSection: string;
  activePositions: ActivePosition[];
  portfolio?: PortfolioPayload;
  intelligence?: IntelligenceSnapshot;
  events?: IntelligenceEvent[];
}): AskArkeosContextPacket {
  const active = args.activePositions;
  const trades = args.portfolio?.trades || [];
  const symbols = latestSymbols(active, trades);
  const firstActive = active[0];
  const recentEvents = (args.events || []).slice(0, 3);
  const pnl = args.portfolio?.pnl_usd;
  const winRate = args.portfolio?.win_rate;
  const totalTrades = args.portfolio?.total_trades;
  const context: AskArkeosContextItem[] = [
    { label: "Strategy", value: "Michael's Love II", tone: "neutral" },
    { label: "Open signals", value: String(active.length), tone: active.length ? "watch" : "neutral" },
    { label: "Closed trades", value: totalTrades == null ? "-" : String(totalTrades), tone: "neutral" },
    { label: "Win rate", value: fmtPct(winRate), tone: Number(winRate) >= 50 ? "good" : "bad" },
    { label: "Closed PnL", value: fmtUsd(pnl), tone: Number(pnl) >= 0 ? "good" : "bad" },
    ...firstActiveContext(firstActive),
  ];

  return {
    schema_version: "ask_arkeos_context_packet.v1",
    generated_at_utc: nowIso(),
    page: "signals",
    page_label: "Signals",
    route: args.route,
    symbol: firstActive?.symbol || symbols[0] || null,
    timeframe: firstActive?.timeframe || "15m",
    scope: "signal_desk",
    selected_section: args.selectedSection,
    strategy: "Michael's Love II",
    confidence: args.intelligence?.freshness?.status === "STALE" ? "DATA_MISSING" : "DESCRIPTIVE_ONLY",
    research_status: "RESEARCH_ONLY",
    primary_question: "What is actionable now, and what should the user inspect before trusting it?",
    summary: active.length
      ? `${active.length} active signal(s). First active: ${symbolShort(firstActive?.symbol)} ${clean(firstActive?.side)} at ${fmtPct(firstActive?.unrealized_roe_pct)} ROE.`
      : "No active signals in the latest live state. Signals page is showing recent closed outcomes and strategy workflow.",
    current_context: context,
    supports: recentEvents.map((ev) => clean(ev.summary)).filter(Boolean),
    conflicts: args.intelligence?.freshness?.status === "STALE" ? ["Intelligence snapshot is stale; live interpretation should be treated carefully."] : [],
    suggested_questions: [
      "Why did this signal fire?",
      "What supports the active trade?",
      "What conflicts with the active trade?",
      "Which terminal page should I inspect next?",
      "Is this only descriptive, or backed by research?",
    ],
    freshness: freshnessFromIntelligence(args.intelligence),
    sources: [
      { label: "Active positions", path: "live_klien-ema/active_positions.json", timestamp_utc: args.intelligence?.live_portfolio_summary?.active_saved_at_utc },
      { label: "Portfolio trades", path: "live_klien-ema/trades_live.csv", status: args.portfolio ? "loaded" : "missing" },
      { label: "Intelligence snapshot", path: "arkeos-intelligence/outputs/live_intelligence_snapshot.json", timestamp_utc: args.intelligence?.generated_at_utc, status: args.intelligence?.status },
    ],
    limitations: [
      "This packet is descriptive and research-aware, not a trade execution command.",
      "Post-trade interpretation must not be treated as live-known evidence.",
      "PMM policy changes require replay, backtest, and forward validation.",
    ],
  };
}

export function buildTerminalAskPacket(args: {
  route: string;
  symbol: string;
  portfolio?: PortfolioPayload | null;
}): AskArkeosContextPacket {
  const section = args.route.includes("fundamentals")
    ? "Fundamentals"
    : args.route.includes("risk")
      ? "Risk"
      : args.route.includes("strategy")
        ? "Strategy"
        : "Deep View";

  const page = section === "Fundamentals"
    ? "fundamentals"
    : section === "Risk"
      ? "risk"
      : section === "Strategy"
        ? "strategy"
        : "deep_view";

  const bySymbol = args.portfolio?.by_symbol?.[args.symbol];

  return {
    schema_version: "ask_arkeos_context_packet.v1",
    generated_at_utc: nowIso(),
    page,
    page_label: `Terminal / ${section}`,
    route: args.route,
    symbol: args.symbol,
    timeframe: "15m / 5m pulse",
    scope: "terminal_evidence_room",
    selected_section: section,
    strategy: null,
    confidence: "DESCRIPTIVE_ONLY",
    research_status: "RESEARCH_ONLY",
    primary_question: "What is the selected terminal page showing for this symbol?",
    summary: `${section} is open for ${args.symbol}. This packet currently carries selected symbol, route, and portfolio state; page-specific chart internals are the next enrichment step.`,
    current_context: [
      { label: "Selected symbol", value: args.symbol, tone: "neutral" },
      { label: "Terminal page", value: section, tone: "neutral" },
      { label: "Portfolio trades", value: args.portfolio?.total_trades == null ? "-" : String(args.portfolio.total_trades), tone: "neutral" },
      { label: "Portfolio PnL", value: fmtUsd(args.portfolio?.pnl_usd), tone: Number(args.portfolio?.pnl_usd) >= 0 ? "good" : "bad" },
      { label: "Symbol win rate", value: fmtPct(bySymbol?.win_rate), tone: Number(bySymbol?.win_rate) >= 50 ? "good" : "bad" },
    ],
    supports: [],
    conflicts: [],
    suggested_questions: [
      section === "Fundamentals" ? "What liquidation shelves matter now?" : "What is this page telling me?",
      section === "Deep View" ? "Where is price relative to value?" : "What should I inspect next?",
      "Is the selected context supportive or conflicting?",
      "What evidence is missing from this packet?",
    ],
    freshness: [{ label: "Terminal shared state", status: "UNKNOWN" }],
    sources: [
      { label: "Terminal selected symbol", path: "dashboard/frontend/src/context/TerminalContext" },
      { label: "Portfolio API", path: "/api/portfolio", status: args.portfolio ? "loaded" : "missing" },
    ],
    limitations: [
      "Terminal packet v1 does not yet include visible chart coordinates or candle-level state.",
      "Deep View and Fundamentals need page-specific packet enrichers in the next pass.",
    ],
  };
}

export function buildDeepViewAskPacket(args: {
  route: string;
  symbol: string;
  interval: string;
  snapshot?: SymbolSnapshot | null;
  portfolio?: PortfolioPayload | null;
}): AskArkeosContextPacket {
  const state = args.snapshot?.state_card;
  const vp = args.snapshot?.price_panel?.volume_profile_24h;
  const atom = state?.atom_snapshot || {};
  const price = args.snapshot?.price_panel?.last_close;
  const bySymbol = args.portfolio?.by_symbol?.[args.symbol];

  const context: AskArkeosContextItem[] = [
    { label: "Selected symbol", value: args.symbol, tone: "neutral" },
    { label: "Last price", value: fmtNum(price, Number(price) < 10 ? 4 : 2), tone: "neutral" },
    { label: "HMM regime", value: clean(state?.hmm_regime), tone: "neutral" },
    { label: "RV state", value: clean(state?.vol_state || state?.vol_regime), tone: "neutral" },
    { label: "VP context", value: clean(state?.vp_context), tone: "neutral" },
    { label: "VA position", value: clean(state?.va_position), tone: "neutral" },
    { label: "POC position", value: clean(state?.ml_poc_position), tone: "neutral" },
    { label: "VPOC", value: fmtNum(vp?.vpoc, Number(vp?.vpoc) < 10 ? 4 : 2), tone: "neutral" },
    { label: "VAH / VAL", value: `${fmtNum(vp?.value_area_high, Number(vp?.value_area_high) < 10 ? 4 : 2)} / ${fmtNum(vp?.value_area_low, Number(vp?.value_area_low) < 10 ? 4 : 2)}`, tone: "neutral" },
    { label: "Atom RV", value: fmtNum(atom.rv ?? atom.atom_rv ?? atom.RV, 1), tone: "neutral" },
    { label: "Atom CSS", value: fmtNum(atom.css ?? atom.atom_css ?? atom.CSS, 1), tone: "neutral" },
    { label: "Symbol win rate", value: fmtPct(bySymbol?.win_rate), tone: Number(bySymbol?.win_rate) >= 50 ? "good" : "bad" },
  ];

  const conflicts: string[] = [];
  if (!args.snapshot) conflicts.push("Deep View snapshot is not loaded; page-specific context is incomplete.");
  if (state?.va_position === "VALUE_AREA" && state?.ml_poc_position === "AT_POC") {
    conflicts.push("Price is inside value near POC, which is contested territory rather than open-air continuation.");
  }

  return {
    schema_version: "ask_arkeos_context_packet.v1",
    generated_at_utc: nowIso(),
    page: "deep_view",
    page_label: "Terminal / Deep View",
    route: args.route,
    symbol: args.symbol,
    timeframe: args.interval,
    scope: "terminal_deep_view",
    selected_section: "Deep View",
    strategy: null,
    confidence: args.snapshot ? "DESCRIPTIVE_ONLY" : "DATA_MISSING",
    research_status: "RESEARCH_ONLY",
    primary_question: "Is price, value location, energy, and confirmation supportive or conflicted?",
    summary: args.snapshot
      ? `${args.symbol} Deep View: ${clean(state?.hmm_regime)} regime, ${clean(state?.vp_context)} / ${clean(state?.va_position)}, price ${fmtNum(price, Number(price) < 10 ? 4 : 2)}.`
      : `${args.symbol} Deep View is open, but the snapshot is not loaded yet.`,
    current_context: context,
    supports: [],
    conflicts,
    suggested_questions: [
      "Where is price relative to value?",
      "Is this EMA environment structurally clean?",
      "What is RV telling us about movement potential?",
      "Is price near VAH, VAL, or VPOC?",
      "What should I compare on Fundamentals?",
    ],
    freshness: [
      { label: "Deep View snapshot", status: args.snapshot ? "FRESH" : "MISSING" },
      { label: "State card", status: state?.last_update ? "FRESH" : "MISSING" },
    ],
    sources: [
      { label: "Snapshot API", path: `/api/snapshot/${args.symbol}`, timestamp_utc: state?.last_update, status: args.snapshot ? "loaded" : "missing" },
      { label: "Portfolio API", path: "/api/portfolio", status: args.portfolio ? "loaded" : "missing" },
    ],
    limitations: [
      "Deep View packet v1 is descriptive; it does not infer a production trade action.",
      "Chart-visible reaction behavior still needs sequence enrichment from context tape and enhancement logs.",
    ],
  };
}

function topMagnetLabel(magnet: HeatmapData["nearest_top"]): string {
  if (!magnet) return "-";
  return `${fmtNum(magnet.price, magnet.price < 10 ? 4 : 2)} ${fmtUsd(magnet.notional_usd)} (${fmtPct(magnet.distance_pct)})`;
}

function wallLabel(wall: Record<string, unknown> | null | undefined): string {
  if (!wall) return "-";
  const price = Number(wall.price);
  const value = Number(wall.value_usd ?? wall.max_value_usd);
  const dist = wall.distance_pct;
  return `${fmtNum(price, price < 10 ? 4 : 2)} ${fmtUsd(value)}${dist != null ? ` (${fmtPct(dist)})` : ""}`;
}

function percentileThreshold(values: number[], p: number): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => b - a);
  return sorted[Math.max(0, Math.floor(sorted.length * p))] ?? 0;
}

function classifyLargePrints(orderflow?: OrderflowData | null) {
  const candles = orderflow?.candles || [];
  const buys = candles.map((c) => c.large_buy ?? 0).filter((v) => v > 0);
  const sells = candles.map((c) => c.large_sell ?? 0).filter((v) => v > 0);
  const buyP03 = percentileThreshold(buys, 0.03);
  const buyP10 = percentileThreshold(buys, 0.10);
  const sellP03 = percentileThreshold(sells, 0.03);
  const sellP10 = percentileThreshold(sells, 0.10);

  const empty = {
    whale_buy_count: 0,
    whale_sell_count: 0,
    block_buy_count: 0,
    block_sell_count: 0,
    recent_whale_buy_count: 0,
    recent_whale_sell_count: 0,
    recent_block_buy_count: 0,
    recent_block_sell_count: 0,
    recent_large_cvd_usd: 0,
    buy_threshold_whale: buyP03,
    sell_threshold_whale: sellP03,
  };

  const out = { ...empty };
  const recentStart = Math.max(0, candles.length - 24);

  candles.forEach((c, idx) => {
    const buy = c.large_buy ?? 0;
    const sell = c.large_sell ?? 0;
    const recent = idx >= recentStart;

    if (buy >= buyP03 && buyP03 > 0) {
      out.whale_buy_count += 1;
      if (recent) out.recent_whale_buy_count += 1;
    } else if (buy >= buyP10 && buyP10 > 0) {
      out.block_buy_count += 1;
      if (recent) out.recent_block_buy_count += 1;
    }

    if (sell >= sellP03 && sellP03 > 0) {
      out.whale_sell_count += 1;
      if (recent) out.recent_whale_sell_count += 1;
    } else if (sell >= sellP10 && sellP10 > 0) {
      out.block_sell_count += 1;
      if (recent) out.recent_block_sell_count += 1;
    }

    if (recent) out.recent_large_cvd_usd += c.large_cvd_usd ?? 0;
  });

  return out;
}

export function buildFundamentalsAskPacket(args: {
  route: string;
  symbol: string;
  activeTab: string;
  heatmap?: HeatmapData | null;
  orderflow?: OrderflowData | null;
}): AskArkeosContextPacket {
  const h = args.heatmap;
  const o = args.orderflow;
  const summary = o?.summary;
  const momentum = o?.momentum_stack;
  const trajectory = o?.trajectory;
  const prints = classifyLargePrints(o);
  const printTone =
    prints.recent_whale_buy_count + prints.recent_block_buy_count > prints.recent_whale_sell_count + prints.recent_block_sell_count
      ? "good"
      : prints.recent_whale_buy_count + prints.recent_block_buy_count < prints.recent_whale_sell_count + prints.recent_block_sell_count
        ? "bad"
        : "neutral";

  const context: AskArkeosContextItem[] = [
    { label: "Selected symbol", value: args.symbol, tone: "neutral" },
    { label: "Active tab", value: clean(args.activeTab), tone: "neutral" },
    { label: "Current price", value: fmtNum(h?.current_price ?? summary?.mid_price, Number(h?.current_price ?? summary?.mid_price) < 10 ? 4 : 2), tone: "neutral" },
    { label: "Whale prints", value: `Buy ${prints.whale_buy_count} / Sell ${prints.whale_sell_count}`, tone: prints.whale_buy_count > prints.whale_sell_count ? "good" : prints.whale_buy_count < prints.whale_sell_count ? "bad" : "neutral" },
    { label: "Block trades", value: `Buy ${prints.block_buy_count} / Sell ${prints.block_sell_count}`, tone: prints.block_buy_count > prints.block_sell_count ? "good" : prints.block_buy_count < prints.block_sell_count ? "bad" : "neutral" },
    { label: "Recent prints", value: `Buy ${prints.recent_whale_buy_count + prints.recent_block_buy_count} / Sell ${prints.recent_whale_sell_count + prints.recent_block_sell_count}`, tone: printTone },
    { label: "Recent large CVD", value: fmtUsd(prints.recent_large_cvd_usd), tone: prints.recent_large_cvd_usd > 0 ? "good" : prints.recent_large_cvd_usd < 0 ? "bad" : "neutral" },
    { label: "Open interest", value: h?.oi_usd == null ? "-" : `$${fmtNum(Number(h.oi_usd) / 1_000_000, 1)}M`, tone: "neutral" },
    { label: "OI trend", value: clean(h?.oi_trend), tone: String(h?.oi_trend || "").includes("INCR") ? "watch" : String(h?.oi_trend || "").includes("DECR") ? "neutral" : "neutral" },
    { label: "L/S ratio", value: h?.long_ratio == null || h?.short_ratio == null ? "-" : `${fmtNum(Number(h.long_ratio) * 100, 0)}% long / ${fmtNum(Number(h.short_ratio) * 100, 0)}% short`, tone: Number(h?.long_ratio) > Number(h?.short_ratio) ? "good" : "bad" },
    { label: "Top trader L/S", value: h?.top_long_ratio == null || h?.top_short_ratio == null ? "-" : `${fmtNum(Number(h.top_long_ratio) * 100, 0)}% long / ${fmtNum(Number(h.top_short_ratio) * 100, 0)}% short`, tone: Number(h?.top_long_ratio) > Number(h?.top_short_ratio) ? "good" : "bad" },
    { label: "In-play liq", value: h?.in_play_count == null ? "-" : String(h.in_play_count), tone: h?.in_play_count ? "watch" : "neutral" },
    { label: "Net pull", value: fmtUsd(h?.net_pull), tone: Number(h?.net_pull) >= 0 ? "good" : "bad" },
    { label: "Nearest short", value: topMagnetLabel(h?.nearest_top), tone: "watch" },
    { label: "Nearest long", value: topMagnetLabel(h?.nearest_bottom), tone: "watch" },
    { label: "Orderflow bias", value: clean(summary?.bias), tone: "neutral" },
    { label: "OB pressure", value: fmtNum(summary?.ob_pressure, 1), tone: Number(summary?.ob_pressure) >= 60 ? "good" : Number(summary?.ob_pressure) <= 40 ? "bad" : "neutral" },
    { label: "Momentum", value: clean(momentum?.verdict), tone: "neutral" },
    { label: "Trajectory", value: trajectory ? `${clean(trajectory.verdict_15m)} / ${clean(trajectory.verdict_1h)}` : "-", tone: trajectory?.aligned ? "good" : "watch" },
    { label: "Best bid wall", value: wallLabel(summary?.best_bid_wall), tone: "good" },
    { label: "Best ask wall", value: wallLabel(summary?.best_ask_wall), tone: "bad" },
  ];

  const conflicts: string[] = [];
  if (!h) conflicts.push("Liquidation heatmap data is missing.");
  if (!o) conflicts.push("Whale orderflow data is missing.");
  if (summary?.ob_spoof_levels && summary.ob_spoof_levels > 0) {
    conflicts.push(`${summary.ob_spoof_levels} spoofed orderbook levels detected; static wall interpretation should be cautious.`);
  }

  return {
    schema_version: "ask_arkeos_context_packet.v1",
    generated_at_utc: nowIso(),
    page: "fundamentals",
    page_label: `Terminal / Fundamentals / ${clean(args.activeTab)}`,
    route: args.route,
    symbol: args.symbol,
    timeframe: "5m / 1m fundamentals",
    scope: "terminal_fundamentals",
    selected_section: args.activeTab,
    strategy: null,
    confidence: h || o ? "DESCRIPTIVE_ONLY" : "DATA_MISSING",
    research_status: "RESEARCH_ONLY",
    primary_question: "What are liquidation, whale/orderflow, OI, and CVD saying behind price?",
    summary: h || o
      ? `${args.symbol} Fundamentals: ${h?.in_play_count ?? 0} in-play liquidation shelves, OI ${clean(h?.oi_trend)}, ${prints.whale_buy_count}/${prints.whale_sell_count} buy/sell whale prints, ${prints.block_buy_count}/${prints.block_sell_count} buy/sell block trades, flow ${clean(summary?.bias)}, momentum ${clean(momentum?.verdict)}.`
      : `${args.symbol} Fundamentals is open, but heatmap and orderflow data are not loaded yet.`,
    current_context: context,
    supports: [],
    conflicts,
    suggested_questions: [
      "Which liquidation shelves matter now?",
      "Are whale walls defending or disappearing?",
      "Is market-order flow aligned with the active signal?",
      "Is this a liquidity magnet or a reaction zone?",
      "What should I compare on Deep View?",
    ],
    freshness: [
      { label: "Heatmap", status: h ? "FRESH" : "MISSING" },
      { label: "Orderflow", status: o ? "FRESH" : "MISSING" },
    ],
    sources: [
      { label: "Heatmap API", path: `/api/v1/fundamentals/heatmap?symbol=${args.symbol}`, timestamp_utc: h?.timestamp, status: h ? "loaded" : "missing" },
      { label: "Orderflow API", path: `/api/v1/fundamentals/orderflow?symbol=${args.symbol}`, status: o ? "loaded" : "missing" },
    ],
    limitations: [
      "Fundamentals packet v1 describes visible microstructure but does not yet validate a trade action.",
      "Walls and liquidation levels require path, persistence, and reaction behavior before becoming PMM policy.",
    ],
  };
}
