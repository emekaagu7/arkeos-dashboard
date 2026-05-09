type OverlayGeometry = {
  entryX: number;
  entryY: number;
  exitX: number | null;
  exitY: number | null;
  slY: number | null;
  tpY: number | null;
  isLong: boolean;
  entryPrice: number;
  sl: number | null;
  tp: number | null;
};

type Props = {
  width: number;
  height: number;
  overlays: OverlayGeometry[];
  showLabels?: boolean;
};

export function HeroOverlayLayer({
  width,
  height,
  overlays,
  showLabels = false,
}: Props) {
  return (
    <svg
      width={width}
      height={height}
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        overflow: "visible",
        zIndex: 12,
      }}
    >
      {overlays.map((trade, idx) => {
        const endX =
          trade.exitX != null ? Math.max(trade.exitX, trade.entryX + 36) : trade.entryX + 110;

        const riskTop =
          trade.slY != null ? Math.min(trade.entryY, trade.slY) : trade.entryY;
        const riskBottom =
          trade.slY != null ? Math.max(trade.entryY, trade.slY) : trade.entryY;

        const rewardTop =
          trade.tpY != null ? Math.min(trade.entryY, trade.tpY) : trade.entryY;
        const rewardBottom =
          trade.tpY != null ? Math.max(trade.entryY, trade.tpY) : trade.entryY;

        return (
          <g key={`trade-overlay-${idx}`}>
            {trade.tpY != null && (
              <>
                <rect
                  x={trade.entryX}
                  y={rewardTop}
                  width={Math.max(endX - trade.entryX, 18)}
                  height={Math.max(rewardBottom - rewardTop, 3)}
                  fill="rgba(22, 163, 74, 0.14)"
                  stroke="rgba(22, 163, 74, 0.5)"
                  strokeWidth={1}
                  rx={2}
                />
                <line
                  x1={trade.entryX}
                  x2={endX}
                  y1={trade.tpY}
                  y2={trade.tpY}
                  stroke="#15803d"
                  strokeWidth={1.25}
                  strokeDasharray="6 4"
                />
                {showLabels && (
                  <text
                    x={endX - 4}
                    y={trade.tpY - 5}
                    fill="#166534"
                    fontSize="11"
                    textAnchor="end"
                    fontWeight="700"
                  >
                    TP {trade.tp?.toFixed(2)}
                  </text>
                )}
              </>
            )}

            {trade.slY != null && (
              <>
                <rect
                  x={trade.entryX}
                  y={riskTop}
                  width={Math.max(endX - trade.entryX, 18)}
                  height={Math.max(riskBottom - riskTop, 3)}
                  fill="rgba(220, 38, 38, 0.14)"
                  stroke="rgba(220, 38, 38, 0.5)"
                  strokeWidth={1}
                  rx={2}
                />
                <line
                  x1={trade.entryX}
                  x2={endX}
                  y1={trade.slY}
                  y2={trade.slY}
                  stroke="#b91c1c"
                  strokeWidth={1.25}
                  strokeDasharray="6 4"
                />
                {showLabels && (
                  <text
                    x={endX - 4}
                    y={trade.slY - 5}
                    fill="#991b1b"
                    fontSize="11"
                    textAnchor="end"
                    fontWeight="700"
                  >
                    SL {trade.sl?.toFixed(2)}
                  </text>
                )}
              </>
            )}

            <line
              x1={trade.entryX}
              x2={endX}
              y1={trade.entryY}
              y2={trade.entryY}
              stroke={trade.isLong ? "#15803d" : "#b91c1c"}
              strokeWidth={1.2}
              opacity={0.85}
            />

            <circle
              cx={trade.entryX}
              cy={trade.entryY}
              r={4}
              fill={trade.isLong ? "#15803d" : "#b91c1c"}
              stroke="#0a0a0a"
              strokeWidth={1}
            />

            {showLabels && (
              <text
                x={trade.entryX + 8}
                y={trade.entryY - 8}
                fill={trade.isLong ? "#166534" : "#991b1b"}
                fontSize="11"
                fontWeight="700"
              >
                {trade.isLong ? "Long" : "Short"} @ {trade.entryPrice.toFixed(2)}
              </text>
            )}

            {trade.exitX != null && trade.exitY != null && (
              <circle
                cx={trade.exitX}
                cy={trade.exitY}
                r={3.2}
                fill="#cbd5e1"
                stroke="#1e293b"
                strokeWidth={1}
              />
            )}
          </g>
        );
      })}
    </svg>
  );
}