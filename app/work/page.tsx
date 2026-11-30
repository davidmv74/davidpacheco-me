import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Work",
  description:
    "0→1 building, scaled in regulated, high-stakes healthcare. Experience, selected work, and writing on product — coming soon.",
  openGraph: {
    title: "Work — David Pacheco",
    description:
      "0→1 building, scaled in regulated, high-stakes healthcare.",
    url: "https://davidpacheco.me/work",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Work — David Pacheco",
    description:
      "0→1 building, scaled in regulated, high-stakes healthcare.",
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
    <div className="space-y-12">
      <section>
        <h1 className="font-serif text-4xl tracking-tight">Work</h1>
        <p className="mt-4 font-serif text-xl leading-relaxed opacity-85">
          0→1 building, scaled in regulated, high-stakes healthcare.
        </p>
      </section>

      <section>
        <h2 className="font-serif text-2xl tracking-tight">Experience</h2>
        <div className="mt-6 space-y-8">
          {EXPERIENCE.map((entry) => (
            <div key={entry.role}>
              <h3 className="font-serif text-lg leading-snug font-semibold">
                {entry.role}
              </h3>
              <p className="mt-1.5 leading-relaxed opacity-75">
                {entry.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="font-serif text-2xl tracking-tight">
          What I&apos;m curious about
        </h2>
        <ul className="mt-5 space-y-2.5">
          {CURIOSITIES.map((item) => (
            <li key={item} className="flex items-baseline gap-3">
              <span
                aria-hidden
                className="h-1.5 w-1.5 shrink-0 translate-y-[-2px] rounded-full bg-accent"
              />
              <span className="leading-relaxed">{item}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
