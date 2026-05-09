export type SeriesPoint = {
  timestamp: string;
  raw_value: number | null;
  display_value: number | null;
  is_placeholder: boolean;
  is_carried_forward: boolean;
};

export type AtomPanelGroup = {
  native_series: Record<string, SeriesPoint[]>;
  aligned_15m_series: Record<string, SeriesPoint[]>;
};

export type CandlePoint = {
  symbol: string;
  interval: string;
  open_time_utc: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  close_time_utc: string;
  quote_asset_volume: number;
  trade_count: number;
  taker_buy_base_volume: number;
  taker_buy_quote_volume: number;
  ema_12: number;
  ema_21: number;
};

export type PricePanel = {
  symbol: string;
  interval: string;
  visible_bars: number;
  warmup_bars: number;
  candles: CandlePoint[];
  volume_profile_24h: {
    vpoc: number;
    value_area_high: number;
    value_area_low: number;
    total_volume: number;
    start_time: string;
    end_time: string;
    hvn_levels: number[];
    lvn_levels: number[];
    histogram: Array<{ price: number; volume: number }>;
  };
  last_close: number;
  last_open_time: string;
};

export type StateCardPayload = {
  last_update: string | null;
  /* energy layer */
  hmm_regime: string | null;
  vol_regime: string | null;
  vol_state: string | null;
  /* structural bias layer */
  vp_context: string | null;
  va_position: string | null;
  ml_poc_position: string | null;
  profile_shape: string | null;
  nearest_short_dist_pct: number | null;
  nearest_long_dist_pct: number | null;
  /* confirmation / flow layer — added in backend v0.2 */
  liq_oi_trend: string | null;
  mo_bias: string | null;
  comp_regime: string | null;
  /* latest atom scores */
  atom_snapshot: Record<string, number | null>;
};

export type TradeOverlay = {
  entry: {
    timestamp: string | null;
    price: number | null;
    side: string | null;
  };
  exit: {
    timestamp: string | null;
    price: number | null;
  };
  risk: {
    sl: number | null;
    tp: number | null;
  };
  performance: {
    roe_usd: number | null;
    roe_pct: number | null;
  };
  hover: Record<string, string | number | null>;
};

export type EquitySummary = {
  last_timestamp: string | null;
  last_equity: number | null;
  points: number;
  /* v0.2+ fields */
  start_equity?: number | null;
  total_pnl?: number | null;
  max_equity?: number | null;
  min_equity?: number | null;
  max_drawdown?: number | null;
  curve?: Array<{ timestamp: string; equity: number }>;
};

export type SymbolSnapshot = {
  symbol: string;
  price_panel: PricePanel;
  atom_panels: {
    energy: AtomPanelGroup;
    positioning: AtomPanelGroup;
    confirmation: AtomPanelGroup;
  };
  state_card: StateCardPayload;
  trade_overlays: TradeOverlay[];
  equity_summary: EquitySummary;
};

export type SymbolsResponse = {
  symbols: string[];
  count: number;
};

export type AtomMode = "aligned_15m_series" | "native_series";