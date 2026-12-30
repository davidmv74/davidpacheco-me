import type { Metadata } from "next";

import PageHeader from "@/components/PageHeader";

export const metadata: Metadata = {
  title: "About",
  description:
    "David Pacheco is an engineer turned product manager in Cambridge, Massachusetts, working on growth and enrollment at Cadence.",
  openGraph: {
    title: "About — David Pacheco",
    description:
      "David Pacheco is an engineer turned product manager in Cambridge, Massachusetts, working on growth and enrollment at Cadence.",
    url: "https://davidpacheco.me/about",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "About — David Pacheco",
    description:
      "David Pacheco is an engineer turned product manager in Cambridge, Massachusetts, working on growth and enrollment at Cadence.",
  },
};

export default function AboutPage() {
  return (
    <div className="space-y-10">
      <section>
        <PageHeader title="About" />
        <div className="mt-8 space-y-5 leading-relaxed">
          <p>
            I&apos;m David Pacheco, an engineer turned product manager in
            Cambridge, Massachusetts. I work on how technology can make
            healthcare easier for patients and the people who care for them.
          </p>
          <p>
            At Cadence, I lead product for growth and enrollment. My teams build
            tools that fit into the health record systems providers already use,
            and systems that help their requests reach the right people quickly.
            I joined as an engineer in 2022 and moved into product in 2024.
          </p>
          <p>
            Before Cadence, I worked on privacy at Facebook and co-founded a
            product inside Meta&apos;s New Product Experimentation team to
            support people returning from incarceration. I studied electrical
            engineering and computer science at MIT, and I&apos;m a native
            Spanish speaker.
          </p>
          <p>
            This site is the home for everything I make outside the day job:
            side projects, things I build at hackathons, and eventually writing.
            Most of it circles the same question: what happens when AI systems
            start acting in the world on our behalf.
          </p>
        </div>
      </section>

      <section>
        <h2 className="font-mono text-xs tracking-wide text-muted">Contact</h2>
        <p className="mt-3 leading-relaxed opacity-80">
          Email:{" "}
          <a
            href="mailto:davidmv74@gmail.com"
            className="underline decoration-accent underline-offset-4 transition-colors hover:text-accent"
          >
            davidmv74@gmail.com
          </a>
          <br />
          LinkedIn:{" "}
          <a
            href="https://www.linkedin.com/in/david-pacheco"
            target="_blank"
            rel="noreferrer"
            className="underline decoration-accent underline-offset-4 transition-colors hover:text-accent"
          >
            linkedin.com/in/david-pacheco
          </a>
        </p>
      </section>
    </div>
  );
}
