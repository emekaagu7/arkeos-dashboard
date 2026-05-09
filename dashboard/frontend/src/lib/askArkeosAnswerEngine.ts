import type {
  AskArkeosAnswer,
  AskArkeosContextItem,
  AskArkeosContextLookup,
  AskArkeosContextPacket,
  AskArkeosContextPath,
  AskArkeosQuestionMode,
} from "../types/askArkeos";
import { humanizeMachineText } from "./askArkeosHumanize";

function clean(value: unknown): string {
  return String(value ?? "-").trim();
}

function itemValue(packet: AskArkeosContextPacket, label: string): string {
  return clean(packet.current_context.find((item) => item.label.toLowerCase() === label.toLowerCase())?.value);
}

function itemsByTone(packet: AskArkeosContextPacket, tone: AskArkeosContextItem["tone"]): AskArkeosContextItem[] {
  return packet.current_context.filter((item) => item.tone === tone);
}

function itemSentence(item: AskArkeosContextItem): string {
  return `${item.label}: ${item.value}`;
}

function limit(items: string[], n = 4): string[] {
  return items.filter(Boolean).slice(0, n);
}

function num(value: unknown): number | null {
  if (value == null || value === "") return null;
  const parsed = Number(String(value).replace("+", ""));
  return Number.isFinite(parsed) ? parsed : null;
}

function compactUsd(value: unknown): string {
  const parsed = num(value);
  if (parsed == null) return "n/a";
  const abs = Math.abs(parsed);
  const sign = parsed < 0 ? "-" : "";
  if (abs >= 1_000_000_000) return `${sign}$${(abs / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}$${(abs / 1_000).toFixed(1)}K`;
  return `${sign}$${abs.toFixed(0)}`;
}

function pct(value: unknown): string {
  const parsed = num(value);
  if (parsed == null) return "n/a";
  return `${parsed >= 0 ? "+" : ""}${parsed.toFixed(2)}%`;
}

function transition(value?: { from?: string | null; to?: string | null }): string {
  if (!value) return "n/a";
  const from = humanizeMachineText(clean(value.from));
  const to = humanizeMachineText(clean(value.to));
  if (!from || from === "-") return to || "n/a";
  if (!to || to === "-") return from || "n/a";
  return from === to ? to : `${from} → ${to}`;
}

function pathLine(label: string, path?: AskArkeosContextPath): string {
  if (!path || path.status !== "ok") return "";
  return `${label}: price ${pct(path.price_return_pct)}, flow ${transition(path.flow)}, OI ${transition(path.oi)}, VP ${transition(path.vp)}, large CVD ${compactUsd(path.large_cvd_usd_sum)}, liq touches ${path.liq_touch_count ?? 0}.`;
}

function lookupLines(lookup?: AskArkeosContextLookup): string[] {
  if (!lookup || lookup.status === "missing") return [];
  const latest = lookup.latest || {};
  const event = lookup.recent_events?.[0];
  return limit([
    pathLine("1h stream", lookup.path?.["1h"]),
    pathLine("4h stream", lookup.path?.["4h"]),
    latest.dashboard_flow_summary ? `Latest flow summary: ${clean(latest.dashboard_flow_summary)}.` : "",
    latest.oi_context_verdict ? `Latest OI read: ${clean(latest.oi_context_verdict)}.` : "",
    latest.liq_zone_mode ? `Liquidation geometry: ${clean(latest.liq_zone_mode)} with net pull ${compactUsd(latest.liq_net_pull_usd)}.` : "",
    event ? `Most recent event: ${clean(event.event_type)} ${clean(event.event_side)} at ${clean(event.event_price)}.` : "",
  ], 6);
}

function latest(lookup: AskArkeosContextLookup | undefined, key: string): unknown {
  return lookup?.latest?.[key];
}

function latestText(lookup: AskArkeosContextLookup | undefined, key: string): string {
  const value = latest(lookup, key);
  return value == null || value === "" ? "n/a" : clean(value);
}

function classifyQuestion(question?: string | null): AskArkeosQuestionMode {
  const q = clean(question).toLowerCase();
  if (!q || q === "-") return "overview";
  if (q.includes("changed") || q.includes("last few") || q.includes("last 4") || q.includes("summarize") || q.includes("shifted")) return "what_changed";
  if (q.includes("whale") || q.includes("wall") || q.includes("orderflow") || q.includes("large print") || q.includes("market-order")) return "whale_alignment";
  if (q.includes("liquidation") || q.includes("shelf") || q.includes("magnet") || q.includes("reaction")) return "liquidation_geometry";
  if (q.includes("value") || q.includes("vah") || q.includes("val") || q.includes("vpoc") || q.includes("poc") || q.includes("fighting")) return "value_conflict";
  if (q.includes("signal") || q.includes("support") || q.includes("direction")) return "signal_support";
  if (q.includes("oi") || q.includes("open interest") || q.includes("leverage")) return "oi_price";
  if (q.includes("inspect") || q.includes("compare") || q.includes("next")) return "inspect_next";
  return "overview";
}

function recentEventBalance(lookup?: AskArkeosContextLookup): { long: number; short: number; text: string } {
  const events = lookup?.recent_events || [];
  const long = events.filter((event) => clean(event.event_side).toUpperCase() === "LONG").length;
  const short = events.filter((event) => clean(event.event_side).toUpperCase() === "SHORT").length;
  const text = long === short ? `${long} long / ${short} short` : long > short ? `${long} long / ${short} short, buy-side dominant` : `${long} long / ${short} short, sell-side dominant`;
  return { long, short, text };
}

function modeRead(
  mode: AskArkeosQuestionMode,
  packet: AskArkeosContextPacket,
  lookup?: AskArkeosContextLookup
): Partial<Pick<AskArkeosAnswer, "direct_answer" | "context_read" | "what_matters" | "supports" | "conflicts" | "uncertainty" | "inspect_next">> {
  const symbol = packet.symbol || lookup?.symbol || "This symbol";
  const p1h = lookup?.path?.["1h"];
  const p4h = lookup?.path?.["4h"];
  const p24h = lookup?.path?.["24h"];
  const eventBalance = recentEventBalance(lookup);
  const flow = latestText(lookup, "dashboard_flow_summary");
  const flowVerdict = latestText(lookup, "flow_mtf_verdict");
  const oi = latestText(lookup, "oi_context_verdict");
  const vp = latestText(lookup, "deep_vp_context");
  const va = latestText(lookup, "deep_va_position");
  const poc = latestText(lookup, "deep_ml_poc_position");
  const liqMode = latestText(lookup, "liq_zone_mode");
  const nearestShort = latestText(lookup, "nearest_short_dist_pct");
  const nearestLong = latestText(lookup, "nearest_long_dist_pct");
  const bidWall = `${latestText(lookup, "best_bid_price")} / ${compactUsd(latest(lookup, "best_bid_usd_M") != null ? Number(latest(lookup, "best_bid_usd_M")) * 1_000_000 : null)}`;
  const askWall = `${latestText(lookup, "best_ask_price")} / ${compactUsd(latest(lookup, "best_ask_usd_M") != null ? Number(latest(lookup, "best_ask_usd_M")) * 1_000_000 : null)}`;

  if (mode === "what_changed") {
    return {
      direct_answer: `${symbol} has to be read as a path, not a snapshot. The useful read is the 1h and 4h transition across price, flow, OI, VP, and large CVD.`,
      context_read: `${pathLine("1h", p1h)} ${pathLine("4h", p4h)}`.trim(),
      what_matters: limit([
        pathLine("1h stream", p1h),
        pathLine("4h stream", p4h),
        pathLine("24h stream", p24h),
        `Latest flow: ${flow}.`,
        `Latest OI: ${oi}.`,
      ], 6),
      inspect_next: [
        "Compare whether the 1h and 4h flow transitions agree or conflict.",
        "Check whether VP/VA changed while price moved, because location changes the meaning of the same flow.",
        "Inspect the most recent big buy/sell event cluster for persistence.",
      ],
    };
  }

  if (mode === "whale_alignment") {
    return {
      direct_answer: `${symbol} whale/orderflow read is descriptive: compare recent large print direction, large CVD, MTF CVD verdict, and passive walls before trusting continuation.`,
      context_read: `Recent events show ${eventBalance.text}; latest flow is ${flow}; MTF verdict is ${flowVerdict}; large CVD on the latest bar is ${compactUsd(latest(lookup, "large_cvd_usd"))}.`,
      what_matters: limit([
        `Recent big event balance: ${eventBalance.text}.`,
        `Latest large CVD: ${compactUsd(latest(lookup, "large_cvd_usd"))}.`,
        `Best bid wall: ${bidWall}.`,
        `Best ask wall: ${askWall}.`,
        `Orderbook pressure: ${latestText(lookup, "ob_pressure_raw")}; spoof levels: ${latestText(lookup, "ob_spoof_levels")}.`,
      ], 6),
      supports: eventBalance.long > eventBalance.short ? ["Recent large event balance leans buy-side."] : eventBalance.short > eventBalance.long ? ["Recent large event balance leans sell-side."] : [],
      conflicts: [
        flow.includes("MIXED") ? "Flow is mixed, so isolated large prints may not be sustained." : "",
        latestText(lookup, "best_bid_state") === "PERSISTENT" && latestText(lookup, "best_ask_state") === "PERSISTENT" ? "Both bid and ask walls are persistent; this can compress price rather than trend cleanly." : "",
      ],
      inspect_next: [
        "Check whether large prints are clustered or isolated.",
        "Compare CVD Flow tab for multi-window persistence.",
        "Check whether the nearest whale wall is being defended, refilled, or disappearing.",
      ],
    };
  }

  if (mode === "liquidation_geometry") {
    return {
      direct_answer: `${symbol} liquidation geometry is about nearby shelves and path of least resistance. A shelf can behave like a magnet before touch and a reaction zone after touch.`,
      context_read: `Current liquidation mode is ${liqMode}; nearest short shelf is ${nearestShort}% away, nearest long shelf is ${nearestLong}% away, and net pull is ${compactUsd(latest(lookup, "liq_net_pull_usd"))}.`,
      what_matters: limit([
        `Nearest short shelf: ${nearestShort}% / ${compactUsd(latest(lookup, "nearest_short_usd_M") != null ? Number(latest(lookup, "nearest_short_usd_M")) * 1_000_000 : null)}.`,
        `Nearest long shelf: ${nearestLong}% / ${compactUsd(latest(lookup, "nearest_long_usd_M") != null ? Number(latest(lookup, "nearest_long_usd_M")) * 1_000_000 : null)}.`,
        `4h liquidation touches: ${p4h?.liq_touch_count ?? 0}.`,
        `Path of least resistance: ${latestText(lookup, "liq_path_of_least_resistance")}.`,
        `Zone mode: ${liqMode}.`,
      ], 6),
      uncertainty: [
        "A liquidation level alone does not tell direction; reaction depends on acceptance/rejection and flow after contact.",
      ],
      inspect_next: [
        "Check whether price is approaching, touching, or rejecting the shelf.",
        "Compare whale walls around the shelf for defended liquidity.",
        "Compare VP/VA levels for overlapping reaction zones.",
      ],
    };
  }

  if (mode === "value_conflict") {
    const valueConflict =
      va.includes("VALUE_AREA") && ((poc.includes("ABOVE") && flow.includes("BEAR")) || (poc.includes("BELOW") && flow.includes("BULL")));
    return {
      direct_answer: `${symbol} value context says where the signal is located. The same EMA/flow read is much weaker when it fires into VAH, VAL, VPOC, or the wrong side of POC.`,
      context_read: `VP is ${vp}, VA is ${va}, POC location is ${poc}, and flow is ${flow}.`,
      what_matters: limit([
        `VP / VA / POC: ${vp} / ${va} / ${poc}.`,
        `VAH: ${latestText(lookup, "deep_vah_price")}; VAL: ${latestText(lookup, "deep_val_price")}.`,
        `Flow summary: ${flow}.`,
        `RV: ${latestText(lookup, "deep_atom_rv")}; CSS: ${latestText(lookup, "deep_atom_css")}.`,
      ], 6),
      conflicts: valueConflict ? ["Possible value-location conflict: flow direction is not clean relative to current value/POC location."] : [],
      inspect_next: [
        "Check whether price is accepted inside value or escaping value.",
        "Compare the trade direction against POC, VAH, and VAL.",
        "Use Fundamentals to see whether external liquidity/whales agree with the value read.",
      ],
    };
  }

  if (mode === "signal_support") {
    return {
      direct_answer: `${symbol} signal support should be judged by confluence, not by EMA alone: energy, value location, flow, OI, liquidation geometry, and whale pressure need to be aligned enough for the setup type.`,
      context_read: `Current read: flow ${flow}, OI ${oi}, VP ${vp}/${va}/${poc}, RV ${latestText(lookup, "deep_atom_rv")}, CSS ${latestText(lookup, "deep_atom_css")}.`,
      what_matters: limit([
        `Energy: RV ${latestText(lookup, "deep_atom_rv")}.`,
        `Location: ${vp} / ${va} / ${poc}.`,
        `Flow: ${flow}.`,
        `OI: ${oi}.`,
        `Liquidation mode: ${liqMode}.`,
        `Recent large event balance: ${eventBalance.text}.`,
      ], 6),
      inspect_next: [
        "If a trade is active, compare current context against the entry context.",
        "If no trade is active, inspect whether the next EMA flip has clean location and energy.",
        "Check correlated symbols before trusting one isolated read.",
      ],
    };
  }

  if (mode === "oi_price") {
    return {
      direct_answer: `${symbol} OI only matters when read against price. Rising OI with price can mean new longs, rising OI against falling price can mean short pressure, and falling OI often means unwinding rather than fresh conviction.`,
      context_read: `OI read is ${oi}; 15m state ${latestText(lookup, "oi_price_state_15m")}; 1h state ${latestText(lookup, "oi_price_state_1h")}; 1h OI delta ${pct(latest(lookup, "oi_delta_1h_pct"))}.`,
      what_matters: limit([
        `15m OI/price: ${latestText(lookup, "oi_price_state_15m")}.`,
        `1h OI/price: ${latestText(lookup, "oi_price_state_1h")}.`,
        `15m OI delta: ${pct(latest(lookup, "oi_delta_15m_pct"))}.`,
        `1h OI delta: ${pct(latest(lookup, "oi_delta_1h_pct"))}.`,
        `Context verdict: ${oi}.`,
      ], 6),
      inspect_next: [
        "Check whether CVD confirms the same side as OI.",
        "Compare liquidation shelves to see if leverage is building into a nearby squeeze zone.",
        "Avoid reading OI in isolation when price is range-bound inside value.",
      ],
    };
  }

  if (mode === "inspect_next") {
    return {
      direct_answer: `${symbol} should be inspected in a fixed order: signal/location first, then energy, then flow, then liquidation/whales, then portfolio context.`,
      context_read: `The current page gives one part of the answer; use the next inspections to check whether independent dimensions agree or conflict.`,
      what_matters: pageInspectNext(packet),
      inspect_next: pageInspectNext(packet),
    };
  }

  return {};
}

function pageInspectNext(packet: AskArkeosContextPacket): string[] {
  if (packet.page === "fundamentals") {
    const activeTab = itemValue(packet, "Active tab");
    if (activeTab.toLowerCase().includes("orderflow")) {
      return [
        "Compare the whale print balance with CVD Flow to see if large prints are persistent or isolated.",
        "Check the Liquidation Heatmap for the nearest magnet or reaction shelf.",
        "Compare Deep View value location before trusting continuation.",
      ];
    }
    if (activeTab.toLowerCase().includes("heatmap")) {
      return [
        "Check whether price is moving into a liquidation vacuum or directly into a dense shelf.",
        "Compare Whale Orderflow to see whether walls are defending the nearest shelf.",
        "Compare Deep View VAH/VAL/VPOC for overlapping reaction zones.",
      ];
    }
    if (activeTab.toLowerCase().includes("oi")) {
      return [
        "Compare OI trend against price direction to separate new leverage from covering or unwinding.",
        "Check CVD Flow to see whether market orders confirm the OI read.",
        "Compare the selected symbol with BTC to avoid reading isolated leverage as broad market conviction.",
      ];
    }
    return [
      "Open Whale Orderflow for market-order and wall confirmation.",
      "Open Liquidation Heatmap for nearby shelves and magnet direction.",
      "Open Deep View for VP, RV, HMM, and EMA context.",
    ];
  }

  if (packet.page === "deep_view") {
    return [
      "Compare Fundamentals for liquidation shelves and whale wall confirmation.",
      "Inspect whether RV is rising or fading over the last few hours.",
      "Check whether price is near VAH, VAL, or VPOC before trusting the EMA signal.",
    ];
  }

  if (packet.page === "signals") {
    return [
      "Inspect the selected signal in Deep View for value location and energy.",
      "Open Fundamentals to check liquidation, whale prints, walls, and OI.",
      "Compare active positions for correlated exposure before adding conviction.",
    ];
  }

  return packet.suggested_questions.slice(0, 3);
}

function buildFundamentalsRead(packet: AskArkeosContextPacket): Pick<AskArkeosAnswer, "direct_answer" | "context_read" | "what_matters"> {
  const symbol = packet.symbol || "This symbol";
  const tab = itemValue(packet, "Active tab");
  const prints = itemValue(packet, "Recent prints");
  const cvd = itemValue(packet, "Recent large CVD");
  const oiTrend = itemValue(packet, "OI trend");
  const ls = itemValue(packet, "L/S ratio");
  const liq = itemValue(packet, "In-play liq");
  const netPull = itemValue(packet, "Net pull");
  const flow = itemValue(packet, "Orderflow bias");
  const momentum = itemValue(packet, "Momentum");
  const trajectory = itemValue(packet, "Trajectory");
  const bid = itemValue(packet, "Best bid wall");
  const ask = itemValue(packet, "Best ask wall");

  const context_read = `${symbol} fundamentals are showing ${flow || "mixed flow"} with ${momentum || "unclear momentum"}. Recent large-print balance is ${prints || "not available"}, recent large CVD is ${cvd || "not available"}, OI is ${oiTrend || "not available"}, and liquidation pressure shows ${liq || "unknown"} in-play shelves with net pull ${netPull || "unknown"}.`;

  const direct_answer = `${symbol} is in a descriptive microstructure read, not a validated trading instruction. The important question is whether orderflow, OI, liquidation geometry, and value location agree or conflict.`;

  return {
    direct_answer,
    context_read,
    what_matters: limit([
      `Active fundamentals view: ${tab || "unknown"}.`,
      `Market-order marker balance: ${prints || "not available"}; large CVD: ${cvd || "not available"}.`,
      `OI state: ${oiTrend || "not available"}; L/S: ${ls || "not available"}.`,
      `Liquidation pressure: ${liq || "unknown"} shelves; net pull ${netPull || "unknown"}.`,
      `Wall map: best bid ${bid || "not available"}; best ask ${ask || "not available"}.`,
      `Flow path: ${trajectory || "not available"}.`,
    ], 5),
  };
}

function buildDeepViewRead(packet: AskArkeosContextPacket): Pick<AskArkeosAnswer, "direct_answer" | "context_read" | "what_matters"> {
  const symbol = packet.symbol || "This symbol";
  const regime = itemValue(packet, "HMM regime");
  const vp = itemValue(packet, "VP context");
  const va = itemValue(packet, "VA position");
  const poc = itemValue(packet, "POC position");
  const rv = itemValue(packet, "Atom RV");
  const css = itemValue(packet, "Atom CSS");

  return {
    direct_answer: `${symbol} Deep View is a structural read: it tells us where the EMA signal sits relative to regime, value, energy, and atom confirmation.`,
    context_read: `${symbol} is in ${regime || "unknown regime"}, with VP ${vp || "unknown"}, VA ${va || "unknown"}, POC ${poc || "unknown"}, RV ${rv || "unknown"}, and CSS ${css || "unknown"}.`,
    what_matters: limit([
      `Regime: ${regime || "unknown"}.`,
      `Value location: ${vp || "unknown"} / ${va || "unknown"} / ${poc || "unknown"}.`,
      `Energy: RV ${rv || "unknown"}.`,
      `Confirmation: CSS ${css || "unknown"}.`,
      "A clean signal should not rely on EMA direction alone; it needs location and energy to make sense.",
    ], 5),
  };
}

function buildOverviewRead(
  packet: AskArkeosContextPacket,
  lookup?: AskArkeosContextLookup
): Pick<AskArkeosAnswer, "direct_answer" | "context_read" | "what_matters" | "inspect_next"> {
  const symbol = packet.symbol || lookup?.symbol || "This symbol";

  if (!lookup || lookup.status === "missing") {
    const bad = itemsByTone(packet, "bad").map(itemSentence);
    const watch = itemsByTone(packet, "watch").map(itemSentence);
    const good = itemsByTone(packet, "good").map(itemSentence);
    const fallback = packet.summary
      ? humanizeMachineText(packet.summary)
      : `${symbol} — context stream is not loaded. Check connection status.`;
    return {
      direct_answer: fallback,
      context_read: fallback,
      what_matters: limit([...bad, ...watch, ...good], 3),
      inspect_next: pageInspectNext(packet),
    };
  }

  const flow = latestText(lookup, "dashboard_flow_summary");
  const flowVerdict = latestText(lookup, "flow_mtf_verdict");
  const vp = latestText(lookup, "deep_vp_context");
  const va = latestText(lookup, "deep_va_position");
  const poc = latestText(lookup, "deep_ml_poc_position");
  const rv = latestText(lookup, "deep_atom_rv");
  const liqMode = latestText(lookup, "liq_zone_mode");
  const p1h = lookup.path?.["1h"];

  const sentences: string[] = [];
  const notable: string[] = [];

  const flowPart = flow !== "n/a" ? flow : flowVerdict !== "n/a" ? flowVerdict : null;
  const rvNum = num(rv);
  const energyPart =
    rvNum !== null
      ? rvNum < 35
        ? "low energy"
        : rvNum > 65
          ? "elevated energy"
          : "moderate energy"
      : null;
  const locationPart =
    va !== "n/a" && vp !== "n/a"
      ? `${va}, ${vp} profile`
      : va !== "n/a"
        ? va
        : vp !== "n/a"
          ? vp
          : null;

  const stateParts = [flowPart, energyPart, locationPart].filter(Boolean) as string[];
  if (stateParts.length > 0) {
    sentences.push(`${symbol}: ${stateParts.join(" — ")}.`);
    notable.push(...stateParts);
  }

  const hasConflict =
    va.includes("VALUE_AREA") &&
    poc !== "n/a" &&
    ((poc.includes("ABOVE") && (flow.includes("BEAR") || flow.includes("SELL"))) ||
      (poc.includes("BELOW") && (flow.includes("BULL") || flow.includes("BUY"))));
  if (hasConflict) {
    sentences.push("Flow is fighting the value location — contested territory.");
    notable.unshift("Value-location conflict.");
  }

  if (liqMode !== "n/a" && liqMode !== "-") {
    notable.push(`Liquidation: ${liqMode}`);
  }

  if (p1h && p1h.status === "ok") {
    const ret = num(p1h.price_return_pct);
    if (ret !== null && Math.abs(ret) > 0.3) {
      sentences.push(`Last hour: price ${pct(p1h.price_return_pct)}, flow ${transition(p1h.flow)}.`);
    }
  }

  const direct_answer =
    sentences.length > 0
      ? sentences.join(" ")
      : `${symbol} — stream is available. Select a question below for a focused read.`;

  return {
    direct_answer,
    context_read: direct_answer,
    what_matters: limit(notable, 3),
    inspect_next: pageInspectNext(packet),
  };
}

export function buildAskArkeosAnswer(
  packet?: AskArkeosContextPacket,
  lookup?: AskArkeosContextLookup,
  selectedQuestion?: string | null
): AskArkeosAnswer | null {
  if (!packet) return null;

  const base =
    packet.page === "fundamentals"
      ? buildFundamentalsRead(packet)
      : packet.page === "deep_view"
        ? buildDeepViewRead(packet)
        : buildOverviewRead(packet, lookup);

  const packetSupports = packet.supports || [];
  const packetConflicts = packet.conflicts || [];
  const streamLines = lookupLines(lookup);
  const questionMode = classifyQuestion(selectedQuestion);
  const routed = modeRead(questionMode, packet, lookup);
  const good = itemsByTone(packet, "good").map(itemSentence);
  const bad = itemsByTone(packet, "bad").map(itemSentence);
  const watch = itemsByTone(packet, "watch").map(itemSentence);
  const stale = packet.freshness
    .filter((f) => !["FRESH", "UNKNOWN"].includes(String(f.status).toUpperCase()))
    .map((f) => `${f.label} is ${f.status}${f.age_minutes != null ? ` (${f.age_minutes.toFixed(1)}m old)` : ""}.`);

  const raw: AskArkeosAnswer = {
    ...base,
    ...routed,
    question_mode: questionMode,
    selected_question: selectedQuestion || null,
    direct_answer: routed.direct_answer || base.direct_answer,
    context_read: routed.context_read || base.context_read,
    what_matters: (routed.what_matters || []).length > 0
      ? limit([...(routed.what_matters || []), ...streamLines, ...base.what_matters], 3)
      : limit([...base.what_matters, ...streamLines], 3),
    supports: limit([...(routed.supports || []), ...packetSupports, ...good], 4),
    conflicts: limit([...(routed.conflicts || []), ...packetConflicts, ...bad], 4),
    uncertainty: limit(
      [
        ...(routed.uncertainty || []),
        ...stale,
        lookup && lookup.status !== "ok"
          ? `Stream lookup is ${String(lookup.status)}; some context sources are missing.`
          : "",
        ...packet.limitations,
        packet.research_status === "RESEARCH_ONLY"
          ? "Research-only read — not a live execution or PMM rule."
          : "",
        watch.length ? `Watch: ${watch.slice(0, 2).join(". ")}` : "",
      ],
      4
    ),
    inspect_next: routed.inspect_next || pageInspectNext(packet),
    sources: [...packet.sources, ...(lookup?.sources || [])],
  };

  return humanizeAnswerFields(raw);
}

function humanizeAnswerFields(a: AskArkeosAnswer): AskArkeosAnswer {
  return {
    ...a,
    direct_answer: humanizeMachineText(a.direct_answer),
    context_read: humanizeMachineText(a.context_read),
    what_matters: a.what_matters.map((x) => humanizeMachineText(x)),
    supports: a.supports.map((x) => humanizeMachineText(x)),
    conflicts: a.conflicts.map((x) => humanizeMachineText(x)),
    uncertainty: a.uncertainty.map((x) => humanizeMachineText(x)),
    inspect_next: a.inspect_next.map((x) => humanizeMachineText(x)),
  };
}
