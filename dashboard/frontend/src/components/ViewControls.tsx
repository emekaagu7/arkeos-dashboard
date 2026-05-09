type Props = {
  interval:          string;
  onIntervalChange:  (v: string) => void;
  atomMode:          "aligned_15m_series" | "native_series";
  onAtomModeChange:  (v: "aligned_15m_series" | "native_series") => void;
};

export function ViewControls({ interval, onIntervalChange, atomMode, onAtomModeChange }: Props) {
  return (
    <div className="t-view-controls">
      {/* Timeframe group */}
      <div className="t-control-group">
        <span className="t-control-label">Timeframe</span>
        <div className="t-toggle-row">
          <button
            type="button"
            className={`t-toggle-btn${interval === "15m" ? " t-toggle-btn--active" : ""}`}
            onClick={() => onIntervalChange("15m")}
          >
            15m
          </button>
          <button
            type="button"
            className="t-toggle-btn"
            disabled
            title="5m price mode in next release"
          >
            5m
          </button>
        </div>
      </div>

      {/* Separator */}
      <div className="t-control-sep" />

      {/* Atom mode group */}
      <div className="t-control-group">
        <span className="t-control-label">Atom Mode</span>
        <div className="t-toggle-row">
          <button
            type="button"
            className={`t-toggle-btn${atomMode === "aligned_15m_series" ? " t-toggle-btn--active" : ""}`}
            onClick={() => onAtomModeChange("aligned_15m_series")}
          >
            Aligned 15m
          </button>
          <button
            type="button"
            className={`t-toggle-btn${atomMode === "native_series" ? " t-toggle-btn--active" : ""}`}
            onClick={() => onAtomModeChange("native_series")}
          >
            Native 5m
          </button>
        </div>
      </div>
    </div>
  );
}
