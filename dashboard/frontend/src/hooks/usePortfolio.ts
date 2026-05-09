import { useCallback, useEffect, useState } from "react";
import { fetchPortfolio, getApiErrorMessage } from "../lib/api";
import type { PortfolioPayload } from "../types/portfolio";

export function usePortfolio() {
  const [portfolio, setPortfolio] = useState<PortfolioPayload | null>(null);
  const [loading, setLoading]     = useState(true);
  const [error, setError]         = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const data = await fetchPortfolio();
      setPortfolio(data);
      setError(null);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  return { portfolio, loading, error, reload: load };
}