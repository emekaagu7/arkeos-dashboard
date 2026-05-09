export type EquityCurvePoint = {
    timestamp: string;
    equity: number;
  };
  
  export type SymbolMetrics = {
    trades: number | null;
    wins: number | null;
    win_rate: number | null;
    pnl_usd: number | null;
    roe_pct: number | null;
    max_dd_usd: number | null;
    equity: number | null;
  };
  
  export type PortfolioTrade = {
    symbol: string | null;
    timeframe: string | null;
    side: string | null;
    entry_time: string | null;
    exit_time: string | null;
    entry_price: number | null;
    exit_price: number | null;
    exit_reason: string | null;
    sl: number | null;
    tp: number | null;
    bars_held: number | null;
    margin_usd: number | null;
    roe_usd: number | null;
    roe_pct: number | null;
    strategy_tag: string | null;
    regime: string | null;
    vp_context: string | null;
    va_position: string | null;
    profile_shape: string | null;
    ml_poc_position: string | null;
    confluence_grade: string | null;
    /** Shadow EMA quality bucket from trades_live.csv (HIGH / MID_HIGH / MID_LOW / LOW). */
    ema_quality: string | null;
    trading_session: string | null;
    vol_regime: string | null;
    vol_state: string | null;
    atom_hmm: number | null;
    atom_rv: number | null;
    atom_vp: number | null;
    atom_vp_ext: number | null;
    atom_mow: number | null;
    atom_liq: number | null;
    atom_css: number | null;
  };
  
  export type PortfolioPayload = {
    total_trades: number | null;
    wins: number | null;
    win_rate: number | null;
    pnl_usd: number | null;
    roe_pct: number | null;
    max_dd_usd: number | null;
    ulcer_index: number | null;
    sharpe_ratio: number | null;
    equity: number | null;
    equity_curve: EquityCurvePoint[];
    trades: PortfolioTrade[];
    by_symbol: Record<string, SymbolMetrics>;
  };