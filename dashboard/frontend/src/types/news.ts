/** Payload from `GET /api/news/summary` — mirrors `news_dashboard_snapshot.json`. */

export type NewsHeadline = {
  title: string;
  source: string;
  collector: string;
  category: string;
  tag: string;
  final_score: number;
  confidence: number;
  keyword_score?: number;
  llm_score?: number | null;
  llm_confidence?: number | null;
  llm_reasoning?: string | null;
  bullish_hits?: string[];
  bearish_hits?: string[];
  neutral_override?: boolean;
  llm_used: boolean;
  published_at?: string | null;
  collected_at?: string | null;
  url?: string | null;
};

export type NewsVerdictBlock = {
  label: string;
  conviction: string;
  emoji: string;
  news_score: number;
  narrative: string;
  story?: string;
  quality_flags: string;
  collector_breakdown: Record<string, number>;
  source_count: number;
  llm_count: number;
  llm_coverage: number;
};

export type NewsPolymarketBlock = {
  btc?: number | null;
  eth?: number | null;
  sol?: number | null;
  composite?: number | null;
  had_market?: boolean | null;
  market_count?: number | null;
  missing_assets?: string[];
  assets?: Record<string, {
    prob?: number | null;
    had_market?: boolean | null;
    title?: string | null;
    volume?: number | null;
  }>;
};

export type NewsCategoryRow = {
  score?: number;
  article_count?: number;
  bullish_count?: number;
  bearish_count?: number;
  neutral_count?: number;
  active?: boolean;
  weight?: number;
  raw_score?: number;
  sample_quality?: number;
  source_count?: number;
};

export type NewsSourceHealth = {
  expected_collectors?: string[];
  active_collector_count?: number;
  verdict_quality?: string;
  collectors?: Record<string, {
    active?: boolean;
    article_count?: number;
    latest_collected_at?: string | null;
  }>;
};

export type NewsSummary = {
  generated_at_utc?: string | null;
  verdict: NewsVerdictBlock;
  polymarket: NewsPolymarketBlock;
  source_health?: NewsSourceHealth;
  category_scores: Record<string, NewsCategoryRow | unknown>;
  top_headlines: NewsHeadline[];
};
