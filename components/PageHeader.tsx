import type { ReactNode } from "react";

/**
 * The opening of every reading page, in the same language as the map: a
 * small bright star, a line of factual small print, a large serif title.
 */
export default function PageHeader({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <header className="relative">
      <p className="flex items-center gap-3 font-mono text-xs tracking-[0.08em] text-accent-bright/90 uppercase">
        <BrightStar />
        {eyebrow}
      </p>
      <h1 className="mt-4 font-serif text-5xl leading-none tracking-tight sm:text-6xl">
        {title}
      </h1>
      {children && (
        <div className="mt-5 font-serif text-xl leading-relaxed text-foreground/85">
          {children}
        </div>
      )}
    </header>
  );
}

/** The map's shipped-work star, small: a core, a bloom and four fine spikes. */
export function BrightStar({ size = 18 }: { size?: number }) {
  return (
    <svg
      aria-hidden
      width={size}
      height={size}
      viewBox="-10 -10 20 20"
      className="shrink-0 overflow-visible"
    >
      <defs>
        <radialGradient id="ph-bloom">
          <stop offset="0%" stopColor="#67e8f9" stopOpacity="0.7" />
          <stop offset="100%" stopColor="#22d3ee" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle r="8" fill="url(#ph-bloom)" />
      <line
        x1="-10"
        x2="10"
        y1="0"
        y2="0"
        stroke="#e6f9ff"
        strokeOpacity="0.55"
        strokeWidth="0.6"
      />
      <line
        y1="-10"
        y2="10"
        x1="0"
        x2="0"
        stroke="#e6f9ff"
        strokeOpacity="0.55"
        strokeWidth="0.6"
      />
      <circle r="1.8" fill="#ffffff" />
    </svg>
  );
}

/** A curiosity on the map: a dim star with a faint ring. */
export function DimStar() {
  return (
    <svg
      aria-hidden
      width="16"
      height="16"
      viewBox="-8 -8 16 16"
      className="shrink-0"
    >
      <circle
        r="6.5"
        fill="none"
        stroke="rgba(230,237,247,0.3)"
        strokeWidth="1"
      />
      <circle r="2" fill="#dbe7f5" fillOpacity="0.75" />
    </svg>
  );
}
