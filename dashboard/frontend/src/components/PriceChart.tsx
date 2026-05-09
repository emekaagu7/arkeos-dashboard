import { useEffect, useMemo, useRef, useState } from "react";
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  LineSeries,
  LineStyle,
  createChart,
  createSeriesMarkers,
} from "lightweight-charts";
import type { IChartApi, ISeriesApi, SeriesMarker, Time } from "lightweight-charts";
import type { PricePanel, TradeOverlay } from "../types/snapshot";
import { HeroOverlayLayer } from "./HeroOverlayLayer";
import { VolumeProfileSidebar } from "./volume-profile-sidebar";
import { emitHoveredTime } from "../lib/events";

/** Palette constants for clean cream/ink chart styling. */
export const CHART_PALETTE = {
  bg:         "#f2efe6",
  grid:       "rgba(10,10,10,0.08)",
  text:       "rgba(10,10,10,0.55)",
  border:     "rgba(10,10,10,0.18)",
  candleUp:   "#f8f8f5",
  candleDown: "#111111",
  candleStroke:"#111111",
  emaBull:    "#4caf50",
  emaBear:    "#ff0000",
  vpoc:       "#8a6a2f",
  vah:        "rgba(138,106,47,0.60)",
  val:        "rgba(138,106,47,0.60)",
} as const;

type Props = {
  pricePanel: PricePanel;
  overlays: TradeOverlay[];
  compact?: boolean;
  /** Chart canvas height in px (keep in sync with hero panel wrapper). */
  chartHeight?: number;
};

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

type ProfileBucketGeometry = {
  price: number;
  y: number;
  width: number;
  isInVa: boolean;
  isVpoc: boolean;
};

type EmaLinePoint = {
  time: Time;
  value: number;
  color: typeof CHART_PALETTE.emaBull | typeof CHART_PALETTE.emaBear;
};

function toUnixSeconds(value: string): number {
  return Math.floor(new Date(value).getTime() / 1000);
}

function floorTo15mUnix(value: string | null): number | null {
  if (!value) return null;
  const seconds = toUnixSeconds(value);
  const bucket = 15 * 60;
  return Math.floor(seconds / bucket) * bucket;
}

function isFiniteNumber(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

function buildOverlayGeometry(
  chart: IChartApi,
  candleSeries: ISeriesApi<"Candlestick">,
  overlays: TradeOverlay[]
): OverlayGeometry[] {
  const timeScale = chart.timeScale();
  const result: OverlayGeometry[] = [];

  for (const overlay of overlays) {
    const entryTime = floorTo15mUnix(overlay.entry.timestamp);
    const exitTime = floorTo15mUnix(overlay.exit.timestamp);
    const entryPrice = overlay.entry.price;

    if (entryTime == null || !isFiniteNumber(entryPrice)) continue;

    const entryX = timeScale.timeToCoordinate(entryTime as Time);
    const entryY = candleSeries.priceToCoordinate(entryPrice);

    if (!isFiniteNumber(entryX) || !isFiniteNumber(entryY)) continue;

    const slY = isFiniteNumber(overlay.risk.sl)
      ? candleSeries.priceToCoordinate(overlay.risk.sl)
      : null;

    const tpY = isFiniteNumber(overlay.risk.tp)
      ? candleSeries.priceToCoordinate(overlay.risk.tp)
      : null;

    const exitX =
      exitTime != null ? timeScale.timeToCoordinate(exitTime as Time) : null;

    const exitY =
      isFiniteNumber(overlay.exit.price)
        ? candleSeries.priceToCoordinate(overlay.exit.price)
        : null;

    result.push({
      entryX,
      entryY,
      exitX: isFiniteNumber(exitX) ? exitX : null,
      exitY: isFiniteNumber(exitY) ? exitY : null,
      slY: isFiniteNumber(slY) ? slY : null,
      tpY: isFiniteNumber(tpY) ? tpY : null,
      isLong: (overlay.entry.side ?? "").toLowerCase() === "long",
      entryPrice,
      sl: isFiniteNumber(overlay.risk.sl) ? overlay.risk.sl : null,
      tp: isFiniteNumber(overlay.risk.tp) ? overlay.risk.tp : null,
    });
  }

  return result;
}

function buildProfileGeometry(
  candleSeries: ISeriesApi<"Candlestick">,
  pricePanel: PricePanel,
  profileWidth: number
): {
  buckets: ProfileBucketGeometry[];
  vpocY: number | null;
  vahY: number | null;
  valY: number | null;
} {
  const histogram = [...pricePanel.volume_profile_24h.histogram].sort(
    (a, b) => a.price - b.price
  );

  const maxVolume = Math.max(...histogram.map((b) => b.volume), 1);

  const buckets: ProfileBucketGeometry[] = histogram
    .map((bucket) => {
      const y = candleSeries.priceToCoordinate(bucket.price);
      if (!isFiniteNumber(y)) return null;

      const normalized = bucket.volume / maxVolume;
      const width = Math.pow(normalized, 0.72) * (profileWidth - 10);

      return {
        price: bucket.price,
        y,
        width,
        isInVa:
          bucket.price >= pricePanel.volume_profile_24h.value_area_low &&
          bucket.price <= pricePanel.volume_profile_24h.value_area_high,
        isVpoc: Math.abs(bucket.price - pricePanel.volume_profile_24h.vpoc) < 1e-9,
      };
    })
    .filter(Boolean) as ProfileBucketGeometry[];

  const vpocY = candleSeries.priceToCoordinate(pricePanel.volume_profile_24h.vpoc);
  const vahY = candleSeries.priceToCoordinate(pricePanel.volume_profile_24h.value_area_high);
  const valY = candleSeries.priceToCoordinate(pricePanel.volume_profile_24h.value_area_low);

  return {
    buckets,
    vpocY: isFiniteNumber(vpocY) ? vpocY : null,
    vahY: isFiniteNumber(vahY) ? vahY : null,
    valY: isFiniteNumber(valY) ? valY : null,
  };
}

export function PriceChart({
  pricePanel,
  overlays,
  compact = false,
  chartHeight = 520,
}: Props) {
  const chartMountRef = useRef<HTMLDivElement | null>(null);

  const [size, setSize] = useState({ width: 900, height: chartHeight });
  const [overlayGeometry, setOverlayGeometry] = useState<OverlayGeometry[]>([]);
  const [profileGeometry, setProfileGeometry] = useState<{
    buckets: ProfileBucketGeometry[];
    vpocY: number | null;
    vahY: number | null;
    valY: number | null;
  }>({
    buckets: [],
    vpocY: null,
    vahY: null,
    valY: null,
  });

  const profileWidth = 210;

  const candleData = useMemo(
    () =>
      pricePanel.candles.map((c) => ({
        time: toUnixSeconds(c.open_time_utc) as Time,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      })),
    [pricePanel.candles]
  );

  const ema12Data = useMemo(
    () =>
      pricePanel.candles
        .map((c) => {
          const fast = c.ema_12;
          const slow = c.ema_21;
          if (!Number.isFinite(fast) || !Number.isFinite(slow)) return null;
          const isBullish = fast >= slow;
          return {
            time: toUnixSeconds(c.open_time_utc) as Time,
            value: fast,
            color: isBullish ? CHART_PALETTE.emaBull : CHART_PALETTE.emaBear,
          };
        })
        .filter((p): p is EmaLinePoint => p != null),
    [pricePanel.candles]
  );

  const ema21Data = useMemo(
    () =>
      pricePanel.candles
        .map((c) => {
          const fast = c.ema_12;
          const slow = c.ema_21;
          if (!Number.isFinite(fast) || !Number.isFinite(slow)) return null;
          const isBullish = fast >= slow;
          return {
            time: toUnixSeconds(c.open_time_utc) as Time,
            value: slow,
            color: isBullish ? CHART_PALETTE.emaBull : CHART_PALETTE.emaBear,
          };
        })
        .filter((p): p is EmaLinePoint => p != null),
    [pricePanel.candles]
  );

  useEffect(() => {
    if (!chartMountRef.current) return;

    const chart = createChart(chartMountRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: CHART_PALETTE.bg },
        textColor: CHART_PALETTE.text,
        fontFamily: "'Inter', system-ui, sans-serif",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: CHART_PALETTE.grid, style: LineStyle.Dotted },
        horzLines: { color: CHART_PALETTE.grid, style: LineStyle.Dotted },
      },
      width: chartMountRef.current.clientWidth,
      height: chartHeight,
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: "rgba(138,106,47,0.5)", labelBackgroundColor: "#111111" },
        horzLine: { color: "rgba(138,106,47,0.5)", labelBackgroundColor: "#111111" },
      },
      rightPriceScale: {
        borderColor: CHART_PALETTE.border,
        textColor: CHART_PALETTE.text,
      },
      leftPriceScale: {
        visible: false,
      },
      timeScale: {
        borderColor: CHART_PALETTE.border,
        timeVisible: true,
        secondsVisible: false,
      },
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor:        CHART_PALETTE.candleUp,
      downColor:      CHART_PALETTE.candleDown,
      borderUpColor:  CHART_PALETTE.candleStroke,
      borderDownColor:CHART_PALETTE.candleStroke,
      wickUpColor:    CHART_PALETTE.candleStroke,
      wickDownColor:  CHART_PALETTE.candleStroke,
    });

    const ema12Series = chart.addSeries(LineSeries, {
      color: CHART_PALETTE.emaBull,
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
    });

    const ema21Series = chart.addSeries(LineSeries, {
      color: CHART_PALETTE.emaBull,
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: false,
    });

    candleSeries.setData(candleData);
    ema12Series.setData(ema12Data);
    ema21Series.setData(ema21Data);

    candleSeries.createPriceLine({
      price: pricePanel.volume_profile_24h.vpoc,
      color: CHART_PALETTE.vpoc,
      lineWidth: 2,
      lineStyle: LineStyle.Dashed,
      axisLabelVisible: true,
      title: "VPOC",
    });

    candleSeries.createPriceLine({
      price: pricePanel.volume_profile_24h.value_area_high,
      color: CHART_PALETTE.vah,
      lineWidth: 1,
      lineStyle: LineStyle.Solid,
      axisLabelVisible: true,
      title: "VAH",
    });

    candleSeries.createPriceLine({
      price: pricePanel.volume_profile_24h.value_area_low,
      color: CHART_PALETTE.val,
      lineWidth: 1,
      lineStyle: LineStyle.Solid,
      axisLabelVisible: true,
      title: "VAL",
    });

    const markers: SeriesMarker<Time>[] = [];

    overlays.forEach((overlay) => {
      const entryTime = floorTo15mUnix(overlay.entry.timestamp);
      const exitTime = floorTo15mUnix(overlay.exit.timestamp);
      const side = overlay.entry.side?.toLowerCase();

      if (entryTime != null && overlay.entry.price != null) {
        markers.push({
          time: entryTime as Time,
          position: side === "long" ? "belowBar" : "aboveBar",
          color: side === "long" ? "#15803d" : "#b91c1c",
          shape: side === "long" ? "arrowUp" : "arrowDown",
          text: "",
        });
      }

      if (exitTime != null && overlay.exit.price != null) {
        markers.push({
          time: exitTime as Time,
          position: "inBar",
          color: "#64748b",
          shape: "circle",
          text: "",
        });
      }
    });

    const seriesMarkers = createSeriesMarkers(candleSeries, markers);

    const recompute = () => {
      setOverlayGeometry(buildOverlayGeometry(chart, candleSeries, overlays));
      setProfileGeometry(buildProfileGeometry(candleSeries, pricePanel, profileWidth));
    };

    chart.timeScale().fitContent();
    recompute();

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) {
          const width = entry.contentRect.width;
          chart.applyOptions({ width });
          setSize({ width, height: chartHeight });
          requestAnimationFrame(recompute);
        }
      }
    });

    resizeObserver.observe(chartMountRef.current);

    const handleVisibleRange = () => {
      requestAnimationFrame(recompute);
    };

    chart.timeScale().subscribeVisibleLogicalRangeChange(handleVisibleRange);

    const onCrosshairMove = (param: import("lightweight-charts").MouseEventParams<Time>) => {
      if (!param.time) {
        emitHoveredTime(null);
        return;
      }
      
      const tsVal = typeof param.time === "number"
        ? param.time
        : (typeof param.time === "object" && param.time !== null && 'timestamp' in param.time)
          ? param.time.timestamp
          : typeof param.time === "string"
            ? new Date(param.time).getTime() / 1000
            : null;
            
      if (tsVal) {
        emitHoveredTime(tsVal as number | string);
      } else {
        emitHoveredTime(null);
      }
    };
    chart.subscribeCrosshairMove(onCrosshairMove);

    return () => {
      seriesMarkers.setMarkers([]);
      chart.timeScale().unsubscribeVisibleLogicalRangeChange(handleVisibleRange);
      chart.unsubscribeCrosshairMove(onCrosshairMove);
      resizeObserver.disconnect();
      chart.remove();
    };
  }, [candleData, ema12Data, ema21Data, overlays, pricePanel, chartHeight]);

  const chartOnly = (
    <div className="t-chart-well" style={{ minHeight: chartHeight }}>
      <div ref={chartMountRef} style={{ position: "relative", zIndex: 1 }} />

      <HeroOverlayLayer
        width={size.width}
        height={size.height}
        overlays={overlayGeometry}
        showLabels={false}
      />

      <VolumeProfileSidebar
        width={profileWidth}
        height={size.height}
        buckets={profileGeometry.buckets}
        vpocY={profileGeometry.vpocY}
        vahY={profileGeometry.vahY}
        valY={profileGeometry.valY}
      />
    </div>
  );

  if (compact) return chartOnly;

  return chartOnly;
}
