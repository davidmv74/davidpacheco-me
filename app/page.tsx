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
    card: "summary",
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
        <h1 className="text-3xl font-semibold leading-snug tracking-tight sm:text-4xl">
          By day I build healthcare products at scale. I write short sci-fi to
          think harder about where the technology I ship is actually going.
        </h1>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        {DOORS.map((door) => (
          <Link
            key={door.href}
            href={door.href}
            className="rounded-xl border border-black/10 p-5 transition-colors hover:bg-black/[0.03] dark:border-white/15 dark:hover:bg-white/[0.04]"
          >
            <span className="text-lg font-semibold">{door.title} →</span>
            <span className="mt-1 block text-sm opacity-70">{door.line}</span>
          </Link>
        ))}
      </section>

      <CoalitionDemo />
    </div>
  );
}
