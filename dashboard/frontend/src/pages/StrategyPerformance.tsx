import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCcw, ShieldCheck, TrendingUp } from "lucide-react";
import { TerminalPageGuide } from "../components/TerminalPageGuide";
import {
  enqueueManualAction,
  fetchActivePositions,
  fetchManualActions,
  getApiErrorMessage,
  type ActivePosition,
} from "../lib/api";

/**
 * EMA Strategy cockpit.
 *
 * This page is intentionally read-only for v1. Manual actions should be added
 * through an auditable queue after the snapshot layer has run live cleanly.
 */
export function StrategyPerformance() {
  const queryClient = useQueryClient();
  const { data, error, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["ema-strategy-active-positions"],
    queryFn: fetchActivePositions,
    refetchInterval: 10_000,
  });
  const { data: manualActions } = useQuery({
    queryKey: ["ema-strategy-manual-actions"],
    queryFn: fetchManualActions,
    refetchInterval: 5_000,
  });
  const manualActionMutation = useMutation({
    mutationFn: enqueueManualAction,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ema-strategy-manual-actions"] });
      queryClient.invalidateQueries({ queryKey: ["ema-strategy-active-positions"] });
    },
  });

  const positions = data?.positions ?? [];
  const savedAt = data?.saved_at_utc ? new Date(data.saved_at_utc) : null;
  const pendingActions = (manualActions?.actions ?? []).filter((action) => action.status === "PENDING");

  const requestClose = (position: ActivePosition) => {
    const ok = window.confirm(`Queue manual close for ${position.symbol} ${position.timeframe}?`);
    if (!ok) return;
    manualActionMutation.mutate({
      action_type: "CLOSE_POSITION",
      symbol: position.symbol,
      timeframe: position.timeframe,
      reason: "dashboard_manual_close",
      requested_by: "dashboard",
    });
  };

  const requestFlattenAll = () => {
    const ok = window.confirm("Queue manual flatten for all open EMA strategy positions?");
    if (!ok) return;
    manualActionMutation.mutate({
      action_type: "FLATTEN_ALL",
      reason: "dashboard_manual_flatten_all",
      requested_by: "dashboard",
    });
  };

  return (
    <div className="t-page">
      <div className="t-page-body">
        <div style={{ display: "grid", gap: 14 }}>
          <TerminalPageGuide
            eyebrow="Terminal / Strategy"
            title="Live EMA strategy cockpit"
            summary="Strategy shows what the bot is currently holding, what the PMM captured at entry, current unrealized state, and the auditable manual-action queue."
            inspect={[
              { label: "Open position state", text: "Check current ROE, max ROE, entry, current price, SL, TP, and how long the trade has been open." },
              { label: "Entry context", text: "Review the market state captured when the EMA signal fired: regime, value location, atom grades, and PMM state." },
              { label: "Manual queue", text: "Manual actions are queued and auditable. Observation and execution are intentionally separated." },
            ]}
            avoid={[
              { label: "Dashboard panic", text: "This page can request manual actions, but research labels and helper text are not automatic exit instructions." },
            ]}
          />
          <section className="t-panel" style={{ padding: 16 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14 }}>
              <div>
                <div className="t-panel-kicker">EMA Strategy</div>
                <h2 style={{ margin: "4px 0 0", fontSize: 22, letterSpacing: "-0.03em" }}>
                  Active Position Cockpit
                </h2>
              </div>
              <button
                type="button"
                className="t-control-button"
                onClick={() => refetch()}
                disabled={isFetching}
              >
                <RefreshCcw size={13} />
                {isFetching ? "Refreshing" : "Refresh"}
              </button>
              <button
                type="button"
                className="t-control-button t-control-button--danger"
                onClick={requestFlattenAll}
                disabled={positions.length === 0 || manualActionMutation.isPending}
              >
                Flatten All
              </button>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 10, marginTop: 14 }}>
              <Metric label="Open Positions" value={String(data?.open_position_count ?? 0)} />
              <Metric label="Equity" value={data?.equity_usd == null ? "-" : `$${data.equity_usd.toFixed(2)}`} />
              <Metric label="Snapshot" value={data?.status === "missing" ? "Missing" : "Live"} tone={data?.status === "missing" ? "warn" : "good"} />
              <Metric label="Manual Queue" value={String(pendingActions.length)} tone={pendingActions.length ? "warn" : "default"} />
            </div>

            <div className="t-panel-kicker" style={{ marginTop: 10 }}>
              Saved UTC: {savedAt ? savedAt.toISOString().slice(11, 19) : "-"}
            </div>

            {data?.status === "missing" && (
              <div className="t-warning-box" style={{ marginTop: 14 }}>
                No active position snapshot exists yet. Start or restart the live runner and it will write
                active_positions.json into the configured live folder.
              </div>
            )}

            {error && (
              <div className="t-warning-box" style={{ marginTop: 14 }}>
                {getApiErrorMessage(error)}
              </div>
            )}
            {manualActionMutation.error && (
              <div className="t-warning-box" style={{ marginTop: 14 }}>
                {getApiErrorMessage(manualActionMutation.error)}
              </div>
            )}
          </section>

          <section className="t-panel" style={{ padding: 16 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
              <TrendingUp size={16} color="var(--t-gold)" />
              <div>
                <div className="t-panel-kicker">Live Book</div>
                <h3 style={{ margin: 0, fontSize: 16 }}>Open EMA Positions</h3>
              </div>
            </div>

            {isLoading ? (
              <div className="skeleton" style={{ height: 140, borderRadius: 10 }} />
            ) : positions.length === 0 ? (
              <div className="t-empty-state">
                <ShieldCheck size={28} strokeWidth={1.4} color="var(--t-gold)" />
                <div>No open EMA strategy positions.</div>
                <span>The cockpit is ready; the live runner has nothing active to report.</span>
              </div>
            ) : (
              <div style={{ display: "grid", gap: 10 }}>
                {positions.map((position) => (
                  <PositionCard
                    key={`${position.symbol}:${position.timeframe}`}
                    position={position}
                    onRequestClose={() => requestClose(position)}
                    actionPending={manualActionMutation.isPending}
                  />
                ))}
              </div>
            )}
          </section>

          <section className="t-panel" style={{ padding: 16 }}>
            <div className="t-panel-kicker">Manual Action Queue</div>
            {(manualActions?.actions ?? []).slice(-8).reverse().map((action) => (
              <div key={action.id} className="t-context-row">
                <span>{action.action_type} {action.symbol ? `${action.symbol}:${action.timeframe}` : ""}</span>
                <strong>{action.status}{action.error ? ` - ${action.error}` : action.result ? ` - ${action.result}` : ""}</strong>
              </div>
            ))}
            {(manualActions?.actions ?? []).length === 0 && (
              <span className="t-muted">No manual actions queued yet.</span>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

function Metric({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: string;
  tone?: "default" | "good" | "warn";
}) {
  const color =
    tone === "good" ? "var(--t-green)" : tone === "warn" ? "var(--t-red)" : "rgba(250,250,247,0.88)";
  return (
    <div className="t-kpi-card" style={{ minHeight: 54 }}>
      <span className="t-kpi-label">{label}</span>
      <span className="t-kpi-value" style={{ color }}>{value}</span>
    </div>
  );
}

function PositionCard({
  position,
  onRequestClose,
  actionPending,
}: {
  position: ActivePosition;
  onRequestClose: () => void;
  actionPending: boolean;
}) {
  const isLong = position.side === "LONG";
  const roeTone = position.unrealized_roe_pct >= 0 ? "var(--t-green)" : "var(--t-red)";
  return (
    <article className="t-card" style={{ padding: 14 }}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
        <div>
          <div className="t-panel-kicker">{position.timeframe} - {position.mode || "EMA"}</div>
          <h3 style={{ margin: "3px 0 0", fontSize: 18 }}>
            {position.symbol} <span style={{ color: isLong ? "var(--t-green)" : "var(--t-red)" }}>{position.side}</span>
          </h3>
        </div>
        <div style={{ textAlign: "right" }}>
          <div className="t-panel-kicker">Unrealized ROE</div>
          <strong style={{ color: roeTone, fontSize: 18 }}>
            {position.unrealized_roe_pct >= 0 ? "+" : ""}
            {position.unrealized_roe_pct.toFixed(2)}%
          </strong>
          <div style={{ marginTop: 8 }}>
            <button
              type="button"
              className="t-control-button t-control-button--danger"
              onClick={onRequestClose}
              disabled={actionPending}
            >
              Request Close
            </button>
          </div>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))", gap: 8, marginTop: 12 }}>
        <Mini label="Entry" value={formatPrice(position.entry_price)} />
        <Mini label="Current" value={formatPrice(position.current_price)} />
        <Mini label="SL" value={position.sl_price == null ? "-" : formatPrice(position.sl_price)} />
        <Mini label="TP" value={position.tp_price == null ? "-" : formatPrice(position.tp_price)} />
        <Mini label="Max ROE" value={`${position.max_roe_pct.toFixed(2)}%`} />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 10 }}>
        <ContextBlock title="Entry Context" data={position.entry_context} />
        <ContextBlock title="PMM State" data={position.pmm_state} />
      </div>
    </article>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="t-mini-stat">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function ContextBlock({ title, data }: { title: string; data: Record<string, unknown> }) {
  const entries = Object.entries(data).slice(0, 8);
  return (
    <div className="t-context-block">
      <div className="t-panel-kicker">{title}</div>
      {entries.length === 0 ? (
        <span className="t-muted">No context captured yet.</span>
      ) : (
        entries.map(([key, value]) => (
          <div key={key} className="t-context-row">
            <span>{key}</span>
            <strong>{String(value)}</strong>
          </div>
        ))
      )}
    </div>
  );
}

function formatPrice(value: number): string {
  if (!Number.isFinite(value)) return "-";
  if (value >= 1000) return value.toFixed(2);
  if (value >= 10) return value.toFixed(4);
  return value.toFixed(6);
}
