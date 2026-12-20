import type { Metadata } from "next";
import GlowPanel from "@/components/GlowPanel";

export const metadata: Metadata = {
  title: "Labs",
  description:
    "Working prototypes. Credence: your context, your rules — a user-owned preference and delegation layer for the agentic web.",
  openGraph: {
    title: "Labs — David Pacheco",
    description: "Working prototypes for the agentic web.",
    url: "https://davidpacheco.me/labs",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Labs — David Pacheco",
    description: "Working prototypes for the agentic web.",
  },
};

const PROJECTS = [
  {
    // A plain anchor, not <Link>: Credence is a static site in public/, outside the app router.
    href: "/labs/credence/index.html",
    title: "Credence",
    line: "Your context, your rules — a user-owned preference and delegation layer for the agentic web.",
    note: "An entry to the Open Agentic Web Challenge. Fictional demo data; bring your own model key.",
  },
];

export default function LabsPage() {
  return (
    <div className="space-y-12">
      <section>
        <h1 className="font-serif text-4xl tracking-tight">Labs</h1>
        <p className="mt-4 font-serif text-xl leading-relaxed opacity-85">
          Working prototypes, live and unfinished.
        </p>
      </section>

      <section className="grid gap-4">
        {PROJECTS.map((project) => (
          <GlowPanel
            key={project.href}
            as="article"
            className="rounded-xl border border-white/10 bg-white/[0.03] p-6 shadow-[inset_0_1px_0_rgba(230,237,247,0.05)] transition-colors duration-300 hover:border-accent/50 hover:bg-white/[0.05]"
          >
            <a href={project.href} className="group block">
              <span className="font-serif text-xl font-semibold">
                {project.title}{" "}
                <span className="inline-block transition-all duration-300 group-hover:translate-x-1 group-hover:text-accent">
                  →
                </span>
              </span>
              <span className="mt-1.5 block leading-relaxed">{project.line}</span>
              <span className="mt-1.5 block text-sm leading-relaxed text-muted">
                {project.note}
              </span>
            </a>
          </GlowPanel>
        ))}
      </section>
    </div>
  );
}
