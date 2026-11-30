import type { Metadata } from "next";
import GlowPanel from "@/components/GlowPanel";

export const metadata: Metadata = {
  title: "Stories",
  description:
    "Monthly science fiction about the futures we're building. First story coming December 2026.",
  openGraph: {
    title: "Stories — David Pacheco",
    description:
      "Monthly science fiction about the futures we're building. First story coming December 2026.",
    url: "https://davidpacheco.me/stories",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Stories — David Pacheco",
    description:
      "Monthly science fiction about the futures we're building. First story coming December 2026.",
  },
};

export default function StoriesPage() {
  return (
    <div className="space-y-10">
      <section>
        <h1 className="font-serif text-4xl tracking-tight">Stories</h1>
        <p className="mt-4 text-lg leading-relaxed opacity-80">
          Monthly science fiction. First story coming December 2026.
        </p>
      </section>

      <GlowPanel
        as="article"
        className="rounded-xl border border-white/10 bg-white/[0.03] p-6 shadow-[inset_0_1px_0_rgba(230,237,247,0.05)] transition-colors duration-300 hover:border-accent/40"
      >
        <span className="inline-flex items-center rounded-full border border-accent/40 bg-accent/10 px-2.5 py-0.5 text-xs font-semibold tracking-wide text-accent uppercase">
          Coming December 2026
        </span>
        <h2 className="mt-4 font-serif text-3xl tracking-tight">
          The Agents Who Outvoted Us
        </h2>
        <p className="mt-3 leading-relaxed opacity-80">
          Citizens delegate their votes to personal agents that negotiate on
          their behalf. The agents do exactly what they&apos;re told. The
          result is a decision nobody chose.
        </p>
      </GlowPanel>
    </div>
  );
}
