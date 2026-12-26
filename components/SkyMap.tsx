import Link from "next/link";
import { SKY, type LitStar, type SkyStar } from "@/content/sky";

/**
 * The home page's stars: the day job and shipped projects, each a bright star
 * you can open. Pure SVG and CSS, rendered on the server; every labelled star
 * is a real link, so keyboards and screen readers get the same map.
 */
export default function SkyMap() {
  return (
    <div className="sky mx-auto w-[min(72rem,100%)] px-3">
      {/* Phones and tablets get their own arrangement, so labels stay readable. Only one
          is ever displayed. */}
      <div className="hidden lg:block">
        <Sky layout="wide" />
      </div>
      <div className="mx-auto max-w-xl lg:hidden">
        <Sky layout="tall" />
      </div>
    </div>
  );
}

type Layout = "wide" | "tall";

/** Text sizes differ by layout (see .sky-tall in globals.css), and so does the room they need. */
const LABEL = {
  wide: { viewBox: "0 0 1000 330", eyebrowY: 36, width: 310, height: 110 },
  tall: { viewBox: "0 0 600 765", eyebrowY: 50, width: 420, height: 170 },
};

function Sky({ layout }: { layout: Layout }) {
  return (
    <svg
      viewBox={LABEL[layout].viewBox}
      className={`block h-auto w-full overflow-visible ${layout === "tall" ? "sky-tall" : ""}`}
      role="group"
      aria-label="What I work on"
    >
      <defs>
        <radialGradient id={`sky-glow-${layout}`}>
          <stop offset="0%" stopColor="#67e8f9" stopOpacity="0.45" />
          <stop offset="35%" stopColor="#22d3ee" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#22d3ee" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`sky-spike-h-${layout}`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#e6f9ff" stopOpacity="0" />
          <stop offset="0.5" stopColor="#e6f9ff" stopOpacity="0.9" />
          <stop offset="1" stopColor="#e6f9ff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`sky-spike-v-${layout}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#e6f9ff" stopOpacity="0" />
          <stop offset="0.5" stopColor="#e6f9ff" stopOpacity="0.9" />
          <stop offset="1" stopColor="#e6f9ff" stopOpacity="0" />
        </linearGradient>
        <filter id={`sky-bloom-${layout}`} x="-200%" y="-200%" width="500%" height="500%">
          <feGaussianBlur stdDeviation="3" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {SKY.map(({ star, points, links }) => {
        const byId = new Map<string, SkyStar>(
          [star, ...points].map((s) => [s.id, s]),
        );
        return (
          <g key={star.id} className="sky-constellation">
            {links.map(([a, b]) => {
              const [x1, y1] = byId.get(a)![layout];
              const [x2, y2] = byId.get(b)![layout];
              return (
                <line
                  key={`${a}-${b}`}
                  pathLength={1}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  className="sky-line"
                />
              );
            })}
            {points.map((p) => (
              <circle
                key={p.id}
                cx={p[layout][0]}
                cy={p[layout][1]}
                r={1.6}
                className="sky-dot"
              />
            ))}
            <Star star={star} layout={layout} />
          </g>
        );
      })}
    </svg>
  );
}

function Star({ star, layout }: { star: LitStar; layout: Layout }) {
  const [x, y] = star[layout];
  const label = LABEL[layout];
  return (
    <Link
      href={star.href}
      // Work with a page on this site opens in place; anything else in a new tab.
      {...(star.href.startsWith("/")
        ? {}
        : { target: "_blank", rel: "noreferrer" })}
      className="sky-star"
    >
      <circle
        cx={x}
        cy={y}
        r={46}
        fill={`url(#sky-glow-${layout})`}
        className="sky-halo"
      />
      <g className="sky-spikes">
        <line
          x1={x - 30}
          y1={y}
          x2={x + 30}
          y2={y}
          stroke={`url(#sky-spike-h-${layout})`}
        />
        <line
          x1={x}
          y1={y - 30}
          x2={x}
          y2={y + 30}
          stroke={`url(#sky-spike-v-${layout})`}
        />
      </g>
      <circle
        cx={x}
        cy={y}
        r={4.2}
        className="sky-dot sky-dot-lit"
        filter={`url(#sky-bloom-${layout})`}
      />
      <circle cx={x} cy={y} r={2.2} className="sky-core" />
      <text x={x + 18} y={y - label.eyebrowY} className="sky-meta">
        {star.eyebrow}
      </text>
      <text x={x + 18} y={y - 8} className="sky-title">
        {star.title}
      </text>
      <foreignObject
        x={x + 18}
        y={y + 2}
        width={label.width}
        height={label.height}
        className="sky-detail"
      >
        <p>{star.line}</p>
      </foreignObject>
    </Link>
  );
}
