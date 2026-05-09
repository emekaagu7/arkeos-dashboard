import { create } from "zustand";

/** Payload shape of a single WebSocket pulse from /api/ws/pulse. */
export interface PulsePayload {
  symbol: string;
  ts: string;
  atom_energy?: number | null;
  atom_sp?: number | null;
  atom_conf?: number | null;
  regime?: string | null;
  price?: number | null;
  equity?: number | null;
  pnl_today?: number | null;
}

export type WsStatus = "connected" | "connecting" | "disconnected";

interface ArkeosState {
  /** Last received WebSocket pulse — null until first message arrives. */
  lastPulse: PulsePayload | null;
  setLastPulse: (p: PulsePayload) => void;

  /** WebSocket connection health. */
  wsStatus: WsStatus;
  setWsStatus: (s: WsStatus) => void;

  /**
   * Last update timestamp string from snapshot state_card.
   * Set by SymbolDeepView whenever a snapshot loads.
   */
  lastUpdate: string | null;
  setLastUpdate: (ts: string | null) => void;
}

export const useArkeosStore = create<ArkeosState>((set) => ({
  lastPulse: null,
  setLastPulse: (p) => set({ lastPulse: p }),

  wsStatus: "disconnected",
  setWsStatus: (s) => set({ wsStatus: s }),

  lastUpdate: null,
  setLastUpdate: (ts) => set({ lastUpdate: ts }),
}));
