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
    <figure className="sky relative left-1/2 w-[min(64rem,calc(100vw-1.5rem))] -translate-x-1/2">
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
          <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.55" />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
        </radialGradient>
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
        r={34}
        fill="url(#sky-glow)"
        className="sky-halo"
      />
      <circle cx={star.x} cy={star.y} r={5} className="sky-dot sky-dot-lit" />
      <text x={star.x + 14} y={star.y - 10} className="sky-title">
        {star.label}
      </text>
      {star.line && (
        <foreignObject
          x={star.x + 14}
          y={star.y - 2}
          width={detailWidth}
          height={detailWidth === 250 ? 140 : 90}
          className="sky-detail"
        >
          <p>{star.line}</p>
        </foreignObject>
      )}
    </>
  );

  return star.external ? (
    <a href={star.href} className="sky-star sky-star-lit">
      {content}
    </a>
  ) : (
    <Link href={star.href!} className="sky-star sky-star-lit">
      {content}
    </Link>
  );
}
