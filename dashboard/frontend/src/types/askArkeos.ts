export type AskArkeosPage =
  | "home"
  | "signals"
  | "terminal"
  | "deep_view"
  | "fundamentals"
  | "risk"
  | "strategy"
  | "intelligence"
  | "education"
  | "news"
  | "unknown";

export type AskArkeosConfidence =
  | "DATA_MISSING"
  | "DESCRIPTIVE_ONLY"
  | "WEAK_HINT"
  | "PROVISIONAL_PATTERN"
  | "VALIDATED_PATTERN"
  | "PRODUCTION_RULE";

export type AskArkeosTone = "good" | "watch" | "bad" | "neutral";

export type AskArkeosSource = {
  label: string;
  path?: string;
  timestamp_utc?: string | null;
  status?: string | null;
};

export type AskArkeosFreshness = {
  label: string;
  status: "FRESH" | "STALE" | "MISSING" | "UNKNOWN" | string;
  age_minutes?: number | null;
};

export type AskArkeosContextItem = {
  label: string;
  value: string;
  tone?: AskArkeosTone;
};

export type AskArkeosContextPacket = {
  schema_version: "ask_arkeos_context_packet.v1";
  generated_at_utc: string;
  page: AskArkeosPage;
  page_label: string;
  route: string;
  symbol?: string | null;
  timeframe?: string | null;
  scope?: string;
  selected_section?: string | null;
  strategy?: string | null;
  confidence: AskArkeosConfidence;
  research_status: "NOT_APPLICABLE" | "RESEARCH_ONLY" | "PROVISIONAL" | "VALIDATED" | "PRODUCTION";
  primary_question: string;
  summary: string;
  current_context: AskArkeosContextItem[];
  supports: string[];
  conflicts: string[];
  suggested_questions: string[];
  freshness: AskArkeosFreshness[];
  sources: AskArkeosSource[];
  limitations: string[];
};

export type AskArkeosAnswer = {
  question_mode?: AskArkeosQuestionMode;
  selected_question?: string | null;
  direct_answer: string;
  context_read: string;
  what_matters: string[];
  supports: string[];
  conflicts: string[];
  uncertainty: string[];
  inspect_next: string[];
  sources: AskArkeosSource[];
};

export type AskArkeosQuestionMode =
  | "overview"
  | "what_changed"
  | "whale_alignment"
  | "liquidation_geometry"
  | "value_conflict"
  | "signal_support"
  | "oi_price"
  | "inspect_next";

export type AskArkeosContextPath = {
  status: string;
  bars_requested?: number;
  bars_available?: number;
  start_timestamp?: string | null;
  end_timestamp?: string | null;
  price_return_pct?: number | null;
  flow?: { from?: string | null; to?: string | null };
  flow_verdict?: { from?: string | null; to?: string | null };
  oi?: { from?: string | null; to?: string | null };
  vp?: { from?: string | null; to?: string | null };
  va?: { from?: string | null; to?: string | null };
  rv?: { from?: number | null; to?: number | null };
  css?: { from?: number | null; to?: number | null };
  large_cvd_usd_sum?: number | null;
  large_buy_usd_sum?: number | null;
  large_sell_usd_sum?: number | null;
  liq_touch_count?: number | null;
};

export type AskArkeosContextLookup = {
  schema_version: "ask_arkeos_context_lookup.v1";
  status: "ok" | "partial" | "missing" | string;
  symbol: string;
  generated_at_utc: string;
  context_timestamp_utc?: string | null;
  freshness?: { status: string; age_minutes?: number | null };
  sources: Array<AskArkeosSource & { freshness?: { status: string; age_minutes?: number | null } }>;
  latest: Record<string, unknown>;
  path: {
    "1h"?: AskArkeosContextPath;
    "4h"?: AskArkeosContextPath;
    "24h"?: AskArkeosContextPath;
  };
  recent_events: Array<Record<string, unknown>>;
  enhancement?: {
    status: string;
    rows_loaded?: number;
    latest?: Record<string, unknown>;
  };
  limits?: string[];
};
