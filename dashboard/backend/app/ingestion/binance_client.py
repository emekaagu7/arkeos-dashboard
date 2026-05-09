from __future__ import annotations

import json
from typing import Optional

import pandas as pd
import requests


class BinanceKlinesClient:
    BASE_URL = "https://api.binance.com/api/v3"

    def fetch_klines(
        self,
        symbol: str,
        interval: str = "15m",
        limit: int = 200,
        start_time_ms: Optional[int] = None,
        end_time_ms: Optional[int] = None,
    ) -> pd.DataFrame:
        """
        Fetch Binance klines and return normalized DataFrame.

        Columns:
            open_time_utc, close_time_utc, open, high, low, close, volume
        """
        params = {
            "symbol": symbol.upper(),
            "interval": interval,
            "limit": int(limit),
        }

        if start_time_ms is not None:
            params["startTime"] = int(start_time_ms)
        if end_time_ms is not None:
            params["endTime"] = int(end_time_ms)

        response = requests.get(f"{self.BASE_URL}/klines", params=params, timeout=20)
        response.raise_for_status()
        rows = response.json()

        if not rows:
            raise ValueError(f"No Binance klines returned for {symbol} {interval}")

        data = []
        for row in rows:
            data.append(
                {
                    "symbol": symbol.upper(),
                    "interval": interval,
                    "open_time_utc": pd.to_datetime(row[0], unit="ms", utc=True),
                    "open": float(row[1]),
                    "high": float(row[2]),
                    "low": float(row[3]),
                    "close": float(row[4]),
                    "volume": float(row[5]),
                    "close_time_utc": pd.to_datetime(row[6], unit="ms", utc=True),
                    "quote_asset_volume": float(row[7]),
                    "trade_count": int(row[8]),
                    "taker_buy_base_volume": float(row[9]),
                    "taker_buy_quote_volume": float(row[10]),
                }
            )

        df = pd.DataFrame(data).sort_values("open_time_utc").reset_index(drop=True)
        return df

    def fetch_24hr_ticker(self, symbols: list[str]) -> list[dict]:
        """
        Fetch 24h ticker stats for multiple symbols in one request.
        """
        if not symbols:
            return []

        payload = json.dumps([s.upper() for s in symbols])
        try:
            response = requests.get(
                f"{self.BASE_URL}/ticker/24hr",
                params={"symbols": payload},
                timeout=20,
            )
            response.raise_for_status()
            rows = response.json()
            if isinstance(rows, list):
                return rows
        except Exception:
            # Fall back to per-symbol fetch so one invalid pair does not
            # break the entire landing tape.
            pass

        out: list[dict] = []
        for symbol in symbols:
            try:
                r = requests.get(
                    f"{self.BASE_URL}/ticker/24hr",
                    params={"symbol": symbol.upper()},
                    timeout=20,
                )
                r.raise_for_status()
                row = r.json()
                if isinstance(row, dict):
                    out.append(row)
            except Exception:
                continue
        return out