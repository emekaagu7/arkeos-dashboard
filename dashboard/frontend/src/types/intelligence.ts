export type IntelligenceEvidence = {
  field?: string;
  source?: string;
  timestamp_utc?: string;
  value?: unknown;
};

export type IntelligenceEvent = {
  schema_version?: string;
  event_id?: string;
  timestamp_utc?: string;
  symbol?: string;
  timeframe?: string;
  trade_key?: string;
  event_type?: string;
  severity?: "INFO" | "WATCH" | "WARNING" | "DANGER" | string;
  direction?: string;
  summary?: string;
  evidence?: IntelligenceEvidence[];
  research_tags?: string[];
  actionability?: string;
};

export type ContextPath4h = {
  rows?: number;
  first_ts_utc?: string;
  latest_ts_utc?: string;
  price_return_pct?: number;
  rv_first?: number;
  rv_latest?: number;
  rv_delta?: number;
  liq_touch_count?: number;
  big_print_count?: number;
  ask_wall_defended_count?: number;
  bid_wall_defended_count?: number;
  flow_verdict_path?: string;
  latest_context_note?: string;
  flow_side_counts?: Record<string, number>;
  regime_counts?: Record<string, number>;
};

export type SymbolIntelligenceSummary = {
  symbol: string;
  timestamp_utc?: string;
  age_minutes?: number;
  price_close?: number;
  dashboard_flow_summary?: string;
  context_regime?: string;
  deep_vp_context?: string;
  deep_va_position?: string;
  deep_ml_poc_position?: string;
  liq_zone_mode?: string;
  oi_context_verdict?: string;
  best_bid_state?: string;
  best_ask_state?: string;
  aggression_state?: string;
  big_print_state?: string;
  market_narrative?: string;
  context_path_4h?: ContextPath4h;
};

export type TradeNarrative = {
  trade_key?: string;
  symbol: string;
  timeframe?: string;
  side?: string;
  status?: string;
  entry_ts_utc?: string;
  health_label?: string;
  action_bias?: string;
  summary?: string;
  pre_entry_narrative?: string;
  in_trade_narrative?: string;
  exit_narrative?: string;
  pmm_attribution?: string;
  metrics?: {
    current_roe_pct?: number;
    max_roe_pct?: number;
    giveback_roe_pct?: number;
  };
  context?: Record<string, unknown>;
  context_path_4h?: ContextPath4h;
  enhancement_path?: Record<string, unknown>;
  evidence_events?: IntelligenceEvent[];
  research_questions?: string[];
};

export type IntelligenceHypothesis = {
  schema_version?: string;
  hypothesis_id?: string;
  created_at_utc?: string;
  statement?: string;
  status?: string;
  evidence?: Array<Record<string, unknown>>;
  scope?: Record<string, unknown>;
  pm_policy_candidate?: Record<string, unknown>;
  required_next_validation?: string[];
};

export type IntelligenceHealth = {
  source_path?: string;
  status?: string;
  overall?: "OK" | "WARN" | "FAIL" | "MISSING" | string;
  counts?: Record<string, number>;
  check_count?: number;
  generated_at_utc?: string | null;
};

export type IntelligenceSnapshotSummary = {
  active_snapshot_ts_utc?: string;
  closed_pnl_usd?: number;
  closed_trades?: number;
  closed_win_rate_pct?: number;
  closed_wins?: number;
  event_count?: number;
  hypothesis_count?: number;
  open_positions?: number;
  pmm_trace_rows?: number;
};

export type IntelligenceFreshness = {
  status?: "FRESH" | "STALE" | "MISSING" | string;
  age_minutes?: number | null;
  active_state_age_minutes?: number | null;
  stale_after_minutes?: number;
  generated_at_utc?: string;
};

export type IntelligenceLivePortfolioSummary = {
  status?: string;
  source_path?: string;
  active_positions_source_path?: string;
  timestamp?: string;
  closed_trades?: number | null;
  closed_wins?: number | null;
  closed_win_rate_pct?: number | null;
  closed_pnl_usd?: number | null;
  equity?: number | null;
  open_positions?: number | null;
  active_saved_at_utc?: string | null;
};

export type IntelligenceSnapshot = {
  schema_version?: string;
  generated_at_utc?: string;
  source_path?: string;
  status?: string;
  summary?: IntelligenceSnapshotSummary;
  symbol_summaries?: SymbolIntelligenceSummary[];
  trade_narratives?: TradeNarrative[];
  events?: IntelligenceEvent[];
  hypotheses?: IntelligenceHypothesis[];
  data_health?: IntelligenceHealth;
  freshness?: IntelligenceFreshness;
  live_portfolio_summary?: IntelligenceLivePortfolioSummary;
  source_paths?: Record<string, unknown>;
};

export type IntelligenceEventsPayload = {
  source_path?: string;
  status?: string;
  count: number;
  limit: number;
  events: IntelligenceEvent[];
};
