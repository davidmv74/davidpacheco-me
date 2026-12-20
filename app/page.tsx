import type { Metadata } from "next";
import Link from "next/link";
import { EntryIndex } from "@/components/EntryRow";
import SkyMap from "@/components/SkyMap";
import Starfield from "@/components/Starfield";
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
      <section className="relative -mx-5 -mt-12 overflow-hidden px-5 pt-16 pb-6 sm:-mx-8 sm:px-8">
        <Starfield />
        <div className="relative">
          <p className="font-mono text-xs tracking-wide text-muted">
            Cambridge, Massachusetts
          </p>
          <h1 className="mt-4 font-serif text-6xl leading-none tracking-tight sm:text-7xl">
            David Pacheco
          </h1>
          <p className="mt-6 max-w-xl font-serif text-2xl leading-snug text-foreground/85">
            {TAGLINE}
          </p>
          <p className="mt-6 text-lg text-muted">
            Background in{" "}
            <Link href="/work" className="text-foreground underline decoration-hairline underline-offset-4 transition-colors hover:decoration-accent">
              Work
            </Link>
            , the longer story in{" "}
            <Link href="/about" className="text-foreground underline decoration-hairline underline-offset-4 transition-colors hover:decoration-accent">
              About
            </Link>
            .
          </p>
        </div>
      </section>

      <section aria-label="Map of my work">
        <SkyMap />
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
