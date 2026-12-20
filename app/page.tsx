import type { Metadata } from "next";
import Link from "next/link";
import { EntryIndex } from "@/components/EntryRow";
import SkyMap from "@/components/SkyMap";
import DeepSky from "@/components/DeepSky";
import { ENTRIES } from "@/content/entries";

const TAGLINE =
  "By day I build healthcare products at scale. On the side I build things, at hackathons and on my own, and write to think harder about where the technology is going.";

export const metadata: Metadata = {
  title: "David Pacheco",
  description: TAGLINE,
  openGraph: {
    title: "David Pacheco",
    description: TAGLINE,
    url: "https://davidpacheco.me",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "David Pacheco",
    description: TAGLINE,
  },
};

export default function Home() {
  return (
    <div className="space-y-16">
      <section className="relative left-1/2 -mt-12 w-screen -translate-x-1/2 overflow-hidden pb-10">
        <DeepSky />
        <div className="relative mx-auto max-w-2xl px-5 pt-20">
          <p className="font-mono text-xs tracking-wide text-muted">
            Cambridge, Massachusetts
          </p>
          <h1 className="mt-4 font-serif text-6xl leading-none tracking-tight sm:text-8xl">
            David Pacheco
          </h1>
          <p className="mt-6 max-w-xl font-serif text-2xl leading-snug text-foreground/85">
            {TAGLINE}
          </p>
          <p className="mt-6 text-lg text-muted">
            Background in{" "}
            <Link
              href="/work"
              className="text-foreground underline decoration-hairline underline-offset-4 transition-colors hover:decoration-accent"
            >
              Work
            </Link>
            , the longer story in{" "}
            <Link
              href="/about"
              className="text-foreground underline decoration-hairline underline-offset-4 transition-colors hover:decoration-accent"
            >
              About
            </Link>
            .
          </p>
        </div>
        <div
          className="relative mt-6"
          aria-label="Map of my work"
          role="region"
        >
          <SkyMap />
        </div>
      </section>

      <section>
        <h2 className="mb-2 font-mono text-xs tracking-wide text-muted">
          Projects
        </h2>
        <EntryIndex entries={ENTRIES} total={ENTRIES} />
      </section>
    </div>
  );
}
