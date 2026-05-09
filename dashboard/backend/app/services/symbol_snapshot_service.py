from __future__ import annotations

from typing import Any, Dict

from app.analytics.state_card import build_state_card
from app.models.symbol_snapshot import SymbolSnapshot
from app.services.atom_service import AtomService
from app.services.equity_service import EquityService
from app.services.market_service import MarketService
from app.services.trade_service import TradeService


class SymbolSnapshotService:
    def __init__(self) -> None:
        self.market_service = MarketService()
        self.atom_service = AtomService()
        self.trade_service = TradeService()
        self.equity_service = EquityService()

    def build_snapshot(
        self,
        symbol: str,
        interval: str = "15m",
        visible_bars: int = 96,
        warmup_bars: int = 80,
    ) -> Dict[str, Any]:
        fetch = self.market_service.get_market_package(
            symbol=symbol,
            interval=interval,
            visible_bars=visible_bars,
            warmup_bars=warmup_bars,
        )
        market_package = fetch.market_package

        atom_df = self.atom_service.get_atom_dataframe(symbol)
        candle_full = fetch.candles_df
        candle_visible = candle_full.tail(visible_bars)
        atom_panels = self.atom_service.get_atom_panels(
            symbol=symbol,
            candle_df=candle_full,
            display_candles=candle_visible,
        )

        state_card = build_state_card(atom_df)
        trade_overlays = self.trade_service.get_trade_overlays(symbol=symbol, timeframe=interval)
        equity_summary = self.equity_service.get_equity_summary()

        snapshot = SymbolSnapshot(
            symbol=symbol.upper(),
            price_panel=market_package,
            atom_panels=atom_panels,
            state_card=state_card,
            trade_overlays=trade_overlays,
            equity_summary=equity_summary,
        )

        return snapshot.to_dict()