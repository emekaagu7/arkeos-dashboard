import { createContext, useContext } from "react";
import type { AskArkeosContextPacket } from "../types/askArkeos";
import type { PortfolioPayload } from "../types/portfolio";

export interface TerminalContextValue {
  /** Currently selected trading symbol, e.g. "SOLUSDT". */
  symbol: string;
  setSymbol: (s: string) => void;
  /** All available symbols fetched from /api/symbols. */
  symbols: string[];

  /** Portfolio — fetched once in GlobalLayout, shared across all pages. */
  portfolio: PortfolioPayload | null;
  portfolioLoading: boolean;
  portfolioError: string | null;
  refreshPortfolio: () => void;

  /** Page-specific Ask Arkeos packet published by terminal child routes. */
  askPagePacket: AskArkeosContextPacket | null;
  setAskPagePacket: (packet: AskArkeosContextPacket | null) => void;
}

export const TerminalContext = createContext<TerminalContextValue>({
  symbol: "SOLUSDT",
  setSymbol: () => {},
  symbols: ["SOLUSDT"],
  portfolio: null,
  portfolioLoading: false,
  portfolioError: null,
  refreshPortfolio: () => {},
  askPagePacket: null,
  setAskPagePacket: () => {},
});

/** Convenience hook — always use inside a terminal route. */
export function useTerminal(): TerminalContextValue {
  return useContext(TerminalContext);
}
