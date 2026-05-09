/**
 * One-liners for the Liquidation Heatmap tab: how to read the chart + the L/S strip.
 */
const HEATMAP_LINES = [
  {
    title: "Heatmap — what you’re looking at",
    body: "Candles are price; coloured liquidation ladders show where the model stacks pain — dense bands mean more notional would trade into stress if price revisits those levels.",
  },
  {
    title: "Heatmap — how to use it",
    body: "Read it as a risk map, not a timer: use clusters to see who is trapped which side of spot, and whether long or short liquidation interest dominates at each strike band.",
  },
  {
    title: "Global L/S vs Top Traders",
    body: "Global is everyone on the venue; Top Traders is the venue’s pro bucket — when pros lean opposite the crowd, the strip is your fastest read on positioning tension.",
  },
  {
    title: "Smart money bias",
    body: "Dial compares top-trader long% to global long% — needle left (red) means pros are more short-heavy than retail is long-heavy; right (green) is the mirror.",
  },
  {
    title: "Liq. gravity",
    body: "Adds estimated pull from liquidation interest above vs below price — net red favours downside pull in the model, net green the opposite; magnitude is USD-scale, not a price target.",
  },
];

export function LiquidationHeatmapPageGuide() {
  return (
    <div
      style={{
        marginTop:       14,
        padding:         "14px 18px",
        background:      "rgba(255,255,255,0.02)",
        border:          "1px solid rgba(255,255,255,0.07)",
        borderRadius:    10,
      }}
    >
      <div
        style={{
          fontSize:       10,
          fontWeight:     700,
          letterSpacing:  "0.12em",
          color:          "rgba(250,250,247,0.42)",
          marginBottom:   12,
        }}
      >
        HOW TO USE THIS PAGE
      </div>
      <ul
        style={{
          margin:         0,
          paddingLeft:    18,
          display:        "flex",
          flexDirection:  "column",
          gap:            12,
          fontSize:       11,
          lineHeight:     1.55,
          color:          "rgba(250,250,247,0.52)",
        }}
      >
        {HEATMAP_LINES.map((row) => (
          <li key={row.title} style={{ listStyleType: "disc" }}>
            <span style={{ color: "#d4af5e", fontWeight: 700 }}>{row.title}: </span>
            {row.body}
          </li>
        ))}
      </ul>
    </div>
  );
}
