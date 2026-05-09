import type { PricePanel, TradeOverlay } from "../types/snapshot";
import { PriceChart } from "./PriceChart";

/** Match `PriceChart` `chartHeight` prop. */
const CHART_HEIGHT_PX = 620;

type Props = {
  pricePanel: PricePanel;
  overlays: TradeOverlay[];
};

export function HeroPricePanel({ pricePanel, overlays }: Props) {
  return (
    <div className="dash-panel-terminal dash-hero-panel">
      <div className="dash-hero-head">
        <div>
          <div className="dash-hero-head-title">Price · EMA 12/21 · Rolling 24h Volume Profile</div>
          <div className="dash-hero-head-sub">
            {pricePanel.symbol} · {pricePanel.interval} · {pricePanel.candles.length} visible bars
          </div>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(6, minmax(68px, 1fr))",
            gap: 10,
            minWidth: 560,
          }}
        >
          <Metric label="Last" value={pricePanel.last_close} />
          <Metric label="Candles" value={pricePanel.candles.length} />
          <Metric label="Overlays" value={overlays.length} />
          <Metric label="VPOC" value={pricePanel.volume_profile_24h.vpoc} />
          <Metric label="VAH" value={pricePanel.volume_profile_24h.value_area_high} />
          <Metric label="VAL" value={pricePanel.volume_profile_24h.value_area_low} />
        </div>
      </div>

      <div className="dash-hero-chart-well" style={{ height: CHART_HEIGHT_PX }}>
        <PriceChart
          pricePanel={pricePanel}
          overlays={overlays}
          compact
          chartHeight={CHART_HEIGHT_PX}
        />
      </div>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="dash-metric-tile">
      <div className="dash-metric-label">{label}</div>
      <div className="dash-metric-value">{value}</div>
    </div>
  );
}
