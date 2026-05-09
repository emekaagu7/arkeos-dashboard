type ProfileBucketGeometry = {
  price: number;
  y: number;
  width: number;
  isInVa: boolean;
  isVpoc: boolean;
};

type Props = {
  width?: number;
  height?: number;
  buckets: ProfileBucketGeometry[];
  vpocY: number | null;
  vahY: number | null;
  valY: number | null;
};

export function VolumeProfileSidebar({
  width = 210,
  height = 420,
  buckets,
  vpocY,
  vahY,
  valY,
}: Props) {
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        width,
        height,
        pointerEvents: "none",
        zIndex: 3,
      }}
    >
      <svg width={width} height={height} style={{ display: "block" }}>
        <defs>
          {/* Non-VA bars: neutral ink on cream */}
          <linearGradient id="vpOuter" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%"   stopColor="rgba(17,17,17,0.34)" />
            <stop offset="100%" stopColor="rgba(17,17,17,0.10)" />
          </linearGradient>

          {/* VA bars: gold accent */}
          <linearGradient id="vpVa" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%"   stopColor="rgba(212,175,94,0.70)" />
            <stop offset="100%" stopColor="rgba(212,175,94,0.15)" />
          </linearGradient>

          {/* Fade overlay to blend into cream chart background */}
          <linearGradient id="vpFade" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%"   stopColor="rgba(242,239,230,0)" />
            <stop offset="100%" stopColor="rgba(242,239,230,1)" />
          </linearGradient>
        </defs>

        {/* Value area band tint */}
        {vahY != null && valY != null && (
          <rect
            x={0}
            y={Math.min(vahY, valY)}
            width={width}
            height={Math.abs(valY - vahY)}
            fill="rgba(212,175,94,0.06)"
          />
        )}

        {/* Histogram bars */}
        {buckets.map((bucket, idx) => {
          const nextY = idx < buckets.length - 1 ? buckets[idx + 1].y : bucket.y + 5;
          const barH  = Math.max(Math.abs(nextY - bucket.y), 3);

          return (
            <rect
              key={`${bucket.price}-${idx}`}
              x={0}
              y={bucket.y - barH / 2}
              width={bucket.width}
              height={barH}
              rx={1}
              fill={bucket.isInVa ? "url(#vpVa)" : "url(#vpOuter)"}
              opacity={bucket.isVpoc ? 1 : bucket.isInVa ? 0.92 : 0.75}
            />
          );
        })}

        {/* Fade overlay — blends right edge into chart bg */}
        <rect x={width - 30} y={0} width={30} height={height} fill="url(#vpFade)" />

        {/* VPOC line — gold */}
        {vpocY != null && (
          <line
            x1={0} x2={width}
            y1={vpocY} y2={vpocY}
            stroke="#d4af5e"
            strokeWidth={1.5}
            strokeDasharray="5 4"
            opacity={0.9}
          />
        )}

        {/* VAH line */}
        {vahY != null && (
          <line
            x1={0} x2={width}
            y1={vahY} y2={vahY}
            stroke="rgba(212,175,94,0.5)"
            strokeWidth={1}
            opacity={0.85}
          />
        )}

        {/* VAL line */}
        {valY != null && (
          <line
            x1={0} x2={width}
            y1={valY} y2={valY}
            stroke="rgba(212,175,94,0.5)"
            strokeWidth={1}
            opacity={0.85}
          />
        )}
      </svg>
    </div>
  );
}
