import Link from "next/link";
import { SKY, type SkyStar } from "@/content/sky";

/**
 * The home page's map of David's work: constellations of curiosities, with
 * shipped work as bright stars you can open and unbuilt ideas as dim ones.
 * Pure SVG and CSS, rendered on the server; every star is a real link or a
 * labelled point, so keyboards and screen readers get the same map.
 */
export default function SkyMap() {
  return (
    <figure className="sky mx-auto w-[min(72rem,100%)] px-3">
      {/* Wide screens see the map as drawn; phones see it turned on its side,
          so labels stay readable. Only one is ever displayed. */}
      <div className="hidden sm:block">
        <Sky layout="wide" />
      </div>
      <div className="sm:hidden">
        <Sky layout="tall" />
      </div>
      <figcaption className="mt-2 px-5 text-center font-mono text-xs text-muted">
        Bright stars are things I&apos;ve built. Dim ones are curiosities
        waiting their turn.
      </figcaption>
    </figure>
  );
}

type Layout = "wide" | "tall";

/** The tall layout turns the wide map a quarter turn: x runs down, y runs right to left. */
function place(layout: Layout, x: number, y: number): [number, number] {
  return layout === "wide" ? [x, y] : [560 - y, x];
}

function Sky({ layout }: { layout: Layout }) {
  const byId = new Map<string, SkyStar>();
  for (const c of SKY) for (const s of c.stars) byId.set(s.id, s);
  const pos = (s: SkyStar) => place(layout, s.x, s.y);

  return (
    <svg
      viewBox={layout === "wide" ? "0 40 1000 510" : "0 40 600 940"}
      className={`block h-auto w-full overflow-visible ${layout === "tall" ? "sky-tall" : ""}`}
      role="group"
      aria-label="A star map of David's work. Bright stars are shipped projects; dim stars are curiosities not yet built."
    >
      <defs>
        <radialGradient id="sky-glow">
          <stop offset="0%" stopColor="#67e8f9" stopOpacity="0.45" />
          <stop offset="35%" stopColor="#22d3ee" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#22d3ee" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="sky-spike-h" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#e6f9ff" stopOpacity="0" />
          <stop offset="0.5" stopColor="#e6f9ff" stopOpacity="0.9" />
          <stop offset="1" stopColor="#e6f9ff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="sky-spike-v" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#e6f9ff" stopOpacity="0" />
          <stop offset="0.5" stopColor="#e6f9ff" stopOpacity="0.9" />
          <stop offset="1" stopColor="#e6f9ff" stopOpacity="0" />
        </linearGradient>
        <filter id="sky-bloom" x="-200%" y="-200%" width="500%" height="500%">
          <feGaussianBlur stdDeviation="3" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {SKY.map((c) => (
        <g key={c.name} className="sky-constellation">
          {c.links.map(([a, b]) => {
            const s = byId.get(a)!;
            const t = byId.get(b)!;
            const lit = Boolean(s.href || t.href);
            const [x1, y1] = pos(s);
            const [x2, y2] = pos(t);
            return (
              <line
                key={`${a}-${b}`}
                pathLength={1}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                className={lit ? "sky-line sky-line-lit" : "sky-line"}
              />
            );
          })}
          {(() => {
            const [lx, ly] = place(layout, c.labelX, c.labelY);
            return (
              <text x={lx} y={ly} className="sky-name">
                {c.name}
              </text>
            );
          })()}
          {c.stars.map((s) => {
            const [x, y] = pos(s);
            return (
              <Star
                key={s.id}
                star={{ ...s, x, y }}
                detailWidth={layout === "wide" ? 260 : 250}
                viewWidth={layout === "wide" ? 1000 : 600}
              />
            );
          })}
        </g>
      ))}
    </svg>
  );
}

function Star({
  star,
  detailWidth,
  viewWidth,
}: {
  star: SkyStar;
  detailWidth: number;
  viewWidth: number;
}) {
  // A label that would run off the right edge sits to the star's left instead.
  const flip =
    star.x + 12 + star.label.length * (viewWidth === 600 ? 12 : 8.5) >
    viewWidth;
  if (star.shape) {
    return <circle cx={star.x} cy={star.y} r={1.6} className="sky-dot" />;
  }

  if (!star.href) {
    // A curiosity: dim, labelled on hover or focus, not a link.
    return (
      <g className="sky-star sky-star-dim" tabIndex={0}>
        <title>{`${star.label}: not built yet`}</title>
        <circle cx={star.x} cy={star.y} r={14} className="sky-hit" />
        <circle
          cx={star.x}
          cy={star.y}
          r={2.6}
          className="sky-dot sky-dot-dim"
        />
        <circle cx={star.x} cy={star.y} r={8} className="sky-ring" />
        <text
          x={flip ? star.x - 12 : star.x + 12}
          y={star.y + 4}
          textAnchor={flip ? "end" : "start"}
          className="sky-label"
        >
          {star.label}
        </text>
      </g>
    );
  }

  const content = (
    <>
      <circle
        cx={star.x}
        cy={star.y}
        r={46}
        fill="url(#sky-glow)"
        className="sky-halo"
      />
      <g className="sky-spikes">
        <line
          x1={star.x - 30}
          y1={star.y}
          x2={star.x + 30}
          y2={star.y}
          stroke="url(#sky-spike-h)"
        />
        <line
          x1={star.x}
          y1={star.y - 30}
          x2={star.x}
          y2={star.y + 30}
          stroke="url(#sky-spike-v)"
        />
      </g>
      <circle
        cx={star.x}
        cy={star.y}
        r={4.2}
        className="sky-dot sky-dot-lit"
        filter="url(#sky-bloom)"
      />
      <circle cx={star.x} cy={star.y} r={2.2} className="sky-core" />
      {star.meta && (
        <text
          x={star.x + 18}
          y={star.y - (detailWidth === 250 ? 50 : 34)}
          className="sky-meta"
        >
          {star.meta}
        </text>
      )}
      <text x={star.x + 18} y={star.y - 8} className="sky-title">
        {star.label}
      </text>
      {star.line && (
        <foreignObject
          x={star.x + 18}
          y={star.y + 2}
          width={detailWidth}
          height={detailWidth === 250 ? 150 : 90}
          className="sky-detail"
        >
          <p>{star.line}</p>
        </foreignObject>
      )}
    </>
  );

  return star.external ? (
    <a
      href={star.href}
      className="sky-star sky-star-lit"
      // Other people's sites open in a new tab; our own static pages don't.
      {...(star.href!.startsWith("http")
        ? { target: "_blank", rel: "noreferrer" }
        : {})}
    >
      {content}
    </a>
  ) : (
    <Link href={star.href!} className="sky-star sky-star-lit">
      {content}
    </Link>
  );
}
