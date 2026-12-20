import type { Metadata } from "next";
import DoorCard from "@/components/DoorCard";
import EntryCard from "@/components/EntryCard";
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

const DOORS = [
  {
    href: "/work",
    title: "Work",
    line: "Products, 0→1 and at scale.",
  },
  {
    href: "/projects",
    title: "Projects",
    line: "Side projects and hackathon builds.",
  },
  {
    href: "/writing",
    title: "Writing",
    line: "Fiction and essays about the futures we're building.",
  },
];

export default function Home() {
  return (
    <div className="space-y-12">
      <section className="relative -m-5 overflow-hidden p-5 sm:-m-8 sm:p-8">
        <Starfield />
        <div className="relative">
          <div aria-hidden className="h-0.5 w-12 rounded bg-accent" />
          <h1 className="mt-6 font-serif text-5xl tracking-tight sm:text-6xl">
            David Pacheco
          </h1>
          <p className="mt-5 font-serif text-2xl leading-relaxed opacity-90">
            {TAGLINE}
          </p>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        {DOORS.map((door) => (
          <DoorCard
            key={door.href}
            href={door.href}
            title={door.title}
            line={door.line}
          />
        ))}
      </section>

      <section>
        <h2 className="font-mono text-xs tracking-wide text-muted uppercase">
          Recent
        </h2>
        <div className="mt-4 grid gap-4">
          {ENTRIES.slice(0, 3).map((entry) => (
            <EntryCard key={entry.title} entry={entry} />
          ))}
        </div>
      </section>
    </div>
  );
}
