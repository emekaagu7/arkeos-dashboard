import { ShieldAlert } from "lucide-react";
import { TerminalPageGuide } from "../components/TerminalPageGuide";

/**
 * Risk Dashboard — Sprint 3.
 * Placeholder while backend endpoints are built.
 */
export function RiskDashboard() {
  return (
    <div className="t-page">
      <div className="t-page-body">
        <TerminalPageGuide
          eyebrow="Terminal / Risk"
          title="Account safety and permission to keep trading"
          summary="Risk is the portfolio safety layer. It should tell the operator whether the account can keep accepting signals, whether funded rules are healthy, and whether drawdown or daily loss limits are becoming dangerous."
          inspect={[
            { label: "Daily limits", text: "Track funded-rule daily loss and whether the system still has permission to trade." },
            { label: "Drawdown", text: "Separate normal strategy variance from account-level danger." },
            { label: "Exposure", text: "Check whether correlated positions are stacking risk in the same market direction." },
          ]}
          avoid={[
            { label: "PnL only", text: "A profitable day can still carry poor risk if exposure or drawdown rules are close to violation." },
          ]}
        />
        <div className="t-placeholder-page">
          <ShieldAlert size={36} strokeWidth={1.2} color="var(--t-gold)" />
          <span className="t-placeholder-page__eyebrow">Terminal · Risk</span>
          <h2 className="t-placeholder-page__title">Risk Dashboard</h2>
          <p className="t-placeholder-page__body">
            FundedGuard status, daily P&amp;L bar chart, drawdown gauge, and
            margin overview. Arriving in Sprint 3.
          </p>
        </div>
      </div>
    </div>
  );
}
