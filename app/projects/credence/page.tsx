import type { Metadata } from "next";
import { getImageProps } from "next/image";
import { Fragment, type ReactNode } from "react";
import { CREDENCE_ESSAY } from "@/content/credence";
import { ENTRIES, KIND_LABEL, formatMonth } from "@/content/entries";

const CREDENCE_URL = "https://credence.davidpacheco.me/";
const entry = ENTRIES.find((e) => e.title === "Credence")!;

const SHARE_IMAGE = {
  url: "/projects/credence/choice-wide.png",
  width: 2360,
  height: 1456,
  alt: "Credence is the choice in between: what a clothes shop hears, and what stays with you.",
};

export const metadata: Metadata = {
  title: "Credence",
  description: entry.line,
  openGraph: {
    title: "Credence — David Pacheco",
    description: entry.line,
    url: "https://davidpacheco.me/projects/credence",
    type: "article",
    images: [SHARE_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: "Credence — David Pacheco",
    description: entry.line,
    images: [SHARE_IMAGE.url],
  },
};

type Shot = { src: string; width: number; height: number };

/** A screenshot of the live site, with a taller crop for phones where the wide one would be too small to read. */
function Screenshot({
  wide,
  phone,
  alt,
  caption,
  narrow,
  priority,
}: {
  wide: Shot;
  phone?: Shot;
  alt: string;
  caption: string;
  /** For a small window: keep it near its real size. */
  narrow?: boolean;
  priority?: boolean;
}) {
  const loading = priority ? ("eager" as const) : ("lazy" as const);
  const { props: wideProps } = getImageProps({
    ...wide,
    alt,
    loading,
    sizes: narrow ? "(min-width: 28rem) 24rem, 90vw" : "(min-width: 62rem) 60rem, 95vw",
  });
  const phoneProps =
    phone && getImageProps({ ...phone, alt, loading, sizes: "90vw" }).props;

  return (
    <figure
      className={
        narrow
          ? "mx-auto max-w-sm"
          : "relative left-1/2 w-[min(60rem,calc(100vw-2.5rem))] -translate-x-1/2"
      }
    >
      <picture>
        {phoneProps && phone && (
          <source
            media="(max-width: 639px)"
            srcSet={phoneProps.srcSet}
            sizes={phoneProps.sizes}
            width={phone.width}
            height={phone.height}
          />
        )}
        <img
          {...wideProps}
          alt={alt}
          className="h-auto w-full rounded-lg border border-hairline"
        />
      </picture>
      <figcaption className="mx-auto mt-3 max-w-[39.5rem] text-base leading-relaxed text-muted">
        {caption}
      </figcaption>
    </figure>
  );
}

function OpenCredence() {
  return (
    <a
      href={CREDENCE_URL}
      className="inline-flex items-center gap-2 rounded-full bg-accent-bright px-6 py-3 text-lg leading-none font-medium text-background transition-colors hover:bg-foreground"
    >
      Open Credence <span aria-hidden>→</span>
    </a>
  );
}

/** Turns [text](url) into links and leaves the rest of the paragraph as written. */
function withLinks(text: string): ReactNode[] {
  return text.split(/(\[[^\]]+\]\([^)]+\))/).map((part, i) => {
    const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    return link ? (
      <a
        key={i}
        href={link[2]}
        target="_blank"
        rel="noreferrer"
        className="underline decoration-accent/50 underline-offset-4 transition-colors hover:decoration-accent"
      >
        {link[1]}
      </a>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    );
  });
}

/** Screenshots inside the essay, each after the paragraph that starts with these words. */
const FIGURES: { after: string; figure: ReactNode }[] = [
  {
    after: "Credence aims to accomplish this",
    figure: (
      <Screenshot
        wide={{ src: "/projects/credence/about-you-wide.png", width: 2360, height: 1366 }}
        phone={{ src: "/projects/credence/about-you-phone.png", width: 800, height: 2144 }}
        alt="Credence's page of what it knows about an example person, in three groups: Never leaves, Agents you allow, and Any trusted agent."
        caption="What Credence knows about an example person, sorted by who gets to hear it. The facts are made up."
      />
    ),
  },
  {
    after: "What surprised me most",
    figure: (
      <Screenshot
        narrow
        wide={{ src: "/projects/credence/trip.png", width: 920, height: 1818 }}
        alt="Credence's window beside a demo travel site. The travel desk heard that the person lives in Cambridge, MA and likes jazz. Credence checked each trip against a $600 budget, which the travel desk never sees."
        caption="Credence's own window, opened by a demo travel site. The site can't tell that there is a budget."
      />
    ),
  },
];

export default function CredencePage() {
  return (
    <article>
      <header>
        <p className="font-mono text-xs tracking-wide text-muted">
          {KIND_LABEL[entry.kind]}
          {entry.date && ` · ${formatMonth(entry.date)}`}
        </p>
        <h1 className="mt-4 font-serif text-5xl leading-none tracking-tight sm:text-6xl">
          Credence
        </h1>
        <p className="mt-5 font-serif text-xl leading-relaxed text-foreground/85">
          {entry.line}
        </p>
        <p className="mt-7">
          <OpenCredence />
        </p>
      </header>

      <div className="mt-12">
        <Screenshot
          priority
          wide={{ src: "/projects/credence/choice-wide.png", width: 2360, height: 1456 }}
          phone={{ src: "/projects/credence/choice-phone.png", width: 720, height: 1334 }}
          alt="From the Credence site: a clothes shop hears smart casual office, size medium and likes navy. The $300 limit, that the boss doesn't know yet, and the new job's pay stay with the person."
          caption="From the Credence site: what a clothes shop hears, and what stays with you."
        />
      </div>

      <div className="mt-12 space-y-6 leading-relaxed">
        {CREDENCE_ESSAY.map((paragraph) => {
          const figure = FIGURES.find((f) => paragraph.startsWith(f.after))?.figure;
          return (
            <Fragment key={paragraph}>
              <p>{withLinks(paragraph)}</p>
              {figure && <div className="py-6">{figure}</div>}
            </Fragment>
          );
        })}
      </div>

      <footer className="mt-12 border-t border-hairline pt-10">
        <OpenCredence />
      </footer>
    </article>
  );
}
