import type { Metadata } from "next";
import DoorCard from "@/components/DoorCard";
import Starfield from "@/components/Starfield";

export const metadata: Metadata = {
  title: "David Pacheco",
  description:
    "By day I build healthcare products at scale. I write short sci-fi to think harder about where the technology I ship is actually going.",
  openGraph: {
    title: "David Pacheco",
    description:
      "By day I build healthcare products at scale. I write short sci-fi to think harder about where the technology I ship is actually going.",
    url: "https://davidpacheco.me",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "David Pacheco",
    description:
      "By day I build healthcare products at scale. I write short sci-fi to think harder about where the technology I ship is actually going.",
  },
};

const DOORS = [
  {
    href: "/work",
    title: "Work",
    line: "Products, 0→1 and at scale.",
  },
  {
    href: "/stories",
    title: "Stories",
    line: "Monthly science fiction about the futures we're building.",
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
            By day I build healthcare products at scale. I write short sci-fi to
            think harder about where the technology I ship is actually going.
          </p>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        {DOORS.map((door) => (
          <DoorCard
            key={door.href}
            href={door.href}
            title={door.title}
            line={door.line}
          />
        ))}
      </section>
    </div>
  );
}
