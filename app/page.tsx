import type { Metadata } from "next";
import Link from "next/link";
import CoalitionDemo from "@/components/CoalitionDemo";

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
      <section>
        <div aria-hidden className="h-0.5 w-12 rounded bg-accent" />
        <h1 className="mt-6 font-serif text-5xl tracking-tight sm:text-6xl">
          David Pacheco
        </h1>
        <p className="mt-5 font-serif text-2xl leading-relaxed opacity-90">
          By day I build healthcare products at scale. I write short sci-fi to
          think harder about where the technology I ship is actually going.
        </p>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        {DOORS.map((door) => (
          <Link
            key={door.href}
            href={door.href}
            className="group rounded-xl border border-black/10 p-6 transition-colors hover:border-accent hover:bg-black/[0.03] dark:border-white/15 dark:hover:bg-white/[0.04]"
          >
            <span className="font-serif text-xl font-semibold">
              {door.title}{" "}
              <span className="transition-colors group-hover:text-accent">
                →
              </span>
            </span>
            <span className="mt-1.5 block text-sm leading-relaxed opacity-70">
              {door.line}
            </span>
          </Link>
        ))}
      </section>

      <CoalitionDemo />
    </div>
  );
}
