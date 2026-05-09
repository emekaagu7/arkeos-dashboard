import { useEffect, useState } from "react";
import { fetchSnapshot, getApiErrorMessage } from "../lib/api";
import type { SymbolSnapshot } from "../types/snapshot";

const DEEP_VIEW_VISIBLE_BARS = 250;
const DEEP_VIEW_WARMUP_BARS = 120;

export function useSnapshot(symbol: string, interval = "15m") {
  const [snapshot, setSnapshot] = useState<SymbolSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    try {
      setLoading(true);
      const data = await fetchSnapshot(
        symbol,
        interval,
        DEEP_VIEW_VISIBLE_BARS,
        DEEP_VIEW_WARMUP_BARS
      );
      setSnapshot(data);
      setError(null);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [symbol, interval]);

  return {
    snapshot,
    loading,
    error,
    reload: load,
  };
}