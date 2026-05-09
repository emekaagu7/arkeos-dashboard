import { useEffect, useRef } from "react";
import { useArkeosStore } from "../store/useArkeosStore";
import type { PulsePayload } from "../store/useArkeosStore";

const WS_URL =
  (import.meta.env.VITE_WS_URL as string | undefined) ??
  `${window.location.protocol === "https:" ? "wss" : "ws"}://${window.location.host}/api/ws/pulse`;

const MIN_BACKOFF_MS  = 500;
const MAX_BACKOFF_MS  = 10_000;

/**
 * Connects to the /api/ws/pulse WebSocket endpoint and pipes messages
 * into the Zustand store.  Uses exponential back-off on disconnect.
 * Call once near the root of the terminal tree (GlobalLayout).
 */
export function usePulse(): void {
  const setLastPulse = useArkeosStore((s) => s.setLastPulse);
  const setWsStatus  = useArkeosStore((s) => s.setWsStatus);

  const wsRef      = useRef<WebSocket | null>(null);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const backoff    = useRef<number>(MIN_BACKOFF_MS);
  const mounted    = useRef<boolean>(true);

  useEffect(() => {
    mounted.current = true;

    function connect() {
      if (!mounted.current) return;

      setWsStatus("connecting");

      const ws = new WebSocket(WS_URL);
      wsRef.current = ws;

      ws.onopen = () => {
        if (!mounted.current) { ws.close(); return; }
        setWsStatus("connected");
        backoff.current = MIN_BACKOFF_MS;
      };

      ws.onmessage = (evt: MessageEvent<string>) => {
        if (!mounted.current) return;
        try {
          const payload = JSON.parse(evt.data) as PulsePayload;
          setLastPulse(payload);
        } catch {
          /* malformed — ignore */
        }
      };

      ws.onerror = () => {
        /* Let onclose drive reconnect */
        ws.close();
      };

      ws.onclose = () => {
        if (!mounted.current) return;
        setWsStatus("disconnected");
        const delay = backoff.current;
        backoff.current = Math.min(backoff.current * 2, MAX_BACKOFF_MS);
        retryTimer.current = setTimeout(connect, delay);
      };
    }

    connect();

    return () => {
      mounted.current = false;
      if (retryTimer.current) clearTimeout(retryTimer.current);
      if (wsRef.current) {
        /* Null the handler so onclose doesn't schedule another retry */
        wsRef.current.onclose = null;
        wsRef.current.close();
      }
      setWsStatus("disconnected");
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
