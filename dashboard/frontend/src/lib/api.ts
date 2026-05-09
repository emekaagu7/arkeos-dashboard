import axios from "axios";
import type { SymbolSnapshot, SymbolsResponse } from "../types/snapshot";
import type { PortfolioPayload } from "../types/portfolio";
import type { NewsSummary } from "../types/news";
import type { IntelligenceEventsPayload, IntelligenceSnapshot } from "../types/intelligence";
import type { AskArkeosContextLookup } from "../types/askArkeos";

const api = axios.create({
  // Use same-origin API path and let Vite proxy to backend in dev.
  baseURL: "/api",
  timeout: 30_000,
});

/** Human-readable message from axios / FastAPI error responses. */
export function getApiErrorMessage(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const d = err.response?.data as { detail?: unknown } | undefined;
    if (d?.detail != null) {
      if (typeof d.detail === "string") return d.detail;
      if (Array.isArray(d.detail)) {
        return d.detail
          .map((x) => (typeof x === "object" && x && "msg" in x ? String((x as { msg: unknown }).msg) : String(x)))
          .join("; ");
      }
    }
    if (err.message) return err.message;
  }
  if (err instanceof Error) return err.message;
  return "Request failed";
}

export async function fetchSymbols(): Promise<SymbolsResponse> {
  const { data } = await api.get<SymbolsResponse>("/symbols");
  return data;
}

export async function fetchSnapshot(
  symbol: string,
  interval = "15m",
  visibleBars = 250,
  warmupBars = 120
): Promise<SymbolSnapshot> {
  const { data } = await api.get<SymbolSnapshot>(`/snapshot/${symbol}`, {
    params: { interval, visible_bars: visibleBars, warmup_bars: warmupBars },
  });
  return data;
}

export async function fetchPortfolio(): Promise<PortfolioPayload> {
  const { data } = await api.get<PortfolioPayload>("/portfolio");
  return data;
}

export type ActivePosition = {
  symbol: string;
  timeframe: string;
  side: "LONG" | "SHORT" | string;
  entry_ts_utc: string;
  age_minutes: number;
  entry_price: number;
  current_price: number;
  sl_price: number | null;
  tp_price: number | null;
  initial_sl_price: number | null;
  qty: number;
  used_usd: number;
  leverage: number;
  unrealized_roe_pct: number;
  max_roe_pct: number;
  bars_held: number;
  bars_to_peak: number;
  partial_taken: boolean;
  trailing_active: boolean;
  param_id: string;
  mode: string;
  regime: Record<string, unknown>;
  entry_context: Record<string, unknown>;
  pmm_state: Record<string, unknown>;
};

export type ActivePositionsPayload = {
  schema_version: string;
  saved_at_utc: string | null;
  mode: string;
  equity_usd: number | null;
  open_position_count: number;
  positions: ActivePosition[];
  last_prices: Record<string, number | null>;
  last_stream_close_time_ms: Record<string, number>;
  source_path?: string;
  status?: "ok" | "missing" | string;
};

export async function fetchActivePositions(): Promise<ActivePositionsPayload> {
  const { data } = await api.get<ActivePositionsPayload>("/ema-strategy/active-positions");
  return data;
}

export type ManualAction = {
  id: string;
  action_type: "CLOSE_POSITION" | "FLATTEN_ALL" | string;
  symbol?: string | null;
  timeframe?: string | null;
  reason?: string;
  requested_by?: string;
  requested_at_utc?: string;
  processed_at_utc?: string;
  status: "PENDING" | "COMPLETED" | "FAILED" | string;
  result?: string;
  error?: string;
};

export type ManualActionsPayload = {
  schema_version: string;
  updated_at_utc: string;
  actions: ManualAction[];
  source_path?: string;
  status?: string;
};

export async function fetchManualActions(): Promise<ManualActionsPayload> {
  const { data } = await api.get<ManualActionsPayload>("/ema-strategy/manual-actions");
  return data;
}

export async function enqueueManualAction(payload: {
  action_type: "CLOSE_POSITION" | "FLATTEN_ALL";
  symbol?: string;
  timeframe?: string;
  reason?: string;
  requested_by?: string;
}): Promise<{ status: string; action: ManualAction }> {
  const { data } = await api.post<{ status: string; action: ManualAction }>(
    "/ema-strategy/manual-actions",
    payload
  );
  return data;
}

export type MarketTickerItem = {
  symbol: string;
  lastPrice: number;
  priceChangePercent: number;
};

export type MarketTickerResponse = {
  symbols: string[];
  count: number;
  items: MarketTickerItem[];
};

export type MarketKlinesResponse = {
  symbol: string;
  interval: string;
  limit: number;
  closes: number[];
};

export async function fetchMarketTicker(symbols: string[]): Promise<MarketTickerResponse> {
  const { data } = await api.get<MarketTickerResponse>("/market/ticker", {
    params: { symbols: symbols.join(",") },
  });
  return data;
}

export async function fetchMarketKlines(
  symbol = "SOLUSDT",
  interval = "5m",
  limit = 80
): Promise<MarketKlinesResponse> {
  const { data } = await api.get<MarketKlinesResponse>("/market/klines", {
    params: { symbol, interval, limit },
  });
  return data;
}

export async function fetchNewsSummary(): Promise<NewsSummary> {
  const { data } = await api.get<NewsSummary>("/news/summary");
  return data;
}

export async function fetchIntelligenceSnapshot(): Promise<IntelligenceSnapshot> {
  const { data } = await api.get<IntelligenceSnapshot>("/intelligence/snapshot");
  return data;
}

export async function fetchIntelligenceEvents(limit = 100): Promise<IntelligenceEventsPayload> {
  const { data } = await api.get<IntelligenceEventsPayload>("/intelligence/events", {
    params: { limit },
  });
  return data;
}

export async function fetchAskArkeosContext(symbol: string): Promise<AskArkeosContextLookup> {
  const { data } = await api.get<AskArkeosContextLookup>(`/intelligence/context/${symbol}`);
  return data;
}
