import type { Metadata } from "next";
import Link from "next/link";
import PageHeader, { DimStar } from "@/components/PageHeader";

export const metadata: Metadata = {
  title: "Work",
  description:
    "0→1 building, scaled in regulated, high-stakes healthcare: experience, and what I'm curious about.",
  openGraph: {
    title: "Work — David Pacheco",
    description: "0→1 building, scaled in regulated, high-stakes healthcare.",
    url: "https://davidpacheco.me/work",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Work — David Pacheco",
    description: "0→1 building, scaled in regulated, high-stakes healthcare.",
  },
};

const EXPERIENCE = [
  {
    role: "Cadence — Senior Product Manager (previously Senior Software Engineer).",
    description:
      "Building remote care technology at scale, in one of the most regulated, highest-stakes corners of software.",
  },
  {
    role: "Meta — Co-Founder / Tech Lead, New Product Experimentation.",
    description:
      "Built and tested new social products with small teams on short clocks.",
  },
  {
    role: "MIT — BS in Electrical Engineering and Computer Science.",
    description: "Research at CSAIL.",
  },
];

const CURIOSITIES = [
  "AI agents as economic actors",
  "Human intent in AI-mediated institutions",
  "Energy",
  "Space",
  "Simulation",
];

export default function WorkPage() {
  return (
    <div className="space-y-16">
      <PageHeader eyebrow="Day job and before" title="Work">
        0→1 building, scaled in regulated, high-stakes healthcare.
      </PageHeader>

      <section aria-labelledby="experience">
        <h2
          id="experience"
          className="font-mono text-xs tracking-wide text-muted"
        >
          Experience
        </h2>
        {/* A short constellation: one lit star per stop, newest first. */}
        <ol className="relative mt-6 space-y-9 pl-9">
          <span
            aria-hidden
            className="absolute top-3 bottom-3 left-[7px] w-px bg-gradient-to-b from-accent/60 via-[rgba(230,237,247,0.18)] to-transparent"
          />
          {EXPERIENCE.map((entry, i) => (
            <li key={entry.role} className="relative">
              <span
                aria-hidden
                className={`absolute top-[0.55em] -left-9 flex h-[15px] w-[15px] items-center justify-center rounded-full ${
                  i === 0
                    ? "bg-accent/15 shadow-[0_0_14px_3px_rgba(34,211,238,0.35)]"
                    : "border border-[rgba(230,237,247,0.25)]"
                }`}
              >
                <span
                  className={`block rounded-full ${
                    i === 0
                      ? "h-[6px] w-[6px] bg-white"
                      : "h-[5px] w-[5px] bg-[#dbe7f5]/75"
                  }`}
                />
              </span>
              <h3 className="font-serif text-xl leading-snug font-semibold">
                {entry.role}
              </h3>
              <p className="mt-1.5 leading-relaxed text-foreground/75">
                {entry.description}
              </p>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="curious">
        <h2 id="curious" className="font-mono text-xs tracking-wide text-muted">
          What I&apos;m curious about
        </h2>
        <ul className="mt-5 grid gap-x-8 gap-y-3 sm:grid-cols-2">
          {CURIOSITIES.map((item) => (
            <li key={item} className="flex items-center gap-3">
              <DimStar />
              <span className="leading-snug">{item}</span>
            </li>
          ))}
        </ul>
        <p className="mt-6 text-base text-muted">
          These are the dim stars on the{" "}
          <Link
            href="/"
            className="text-foreground underline decoration-hairline underline-offset-4 transition-colors hover:decoration-accent"
          >
            map
          </Link>
          . They light up when I ship something there.
        </p>
      </section>
    </div>
  );
}
