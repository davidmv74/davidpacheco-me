import type { Metadata } from "next";

import PageHeader from "@/components/PageHeader";

export const metadata: Metadata = {
  title: "About",
  description:
    "David Pacheco — Senior Product Manager. Previously software engineering and a startup.",
  openGraph: {
    title: "About — David Pacheco",
    description:
      "David Pacheco — Senior Product Manager. Previously software engineering and a startup.",
    url: "https://davidpacheco.me/about",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "About — David Pacheco",
    description:
      "David Pacheco — Senior Product Manager. Previously software engineering and a startup.",
  },
};

export default function AboutPage() {
  return (
    <div className="space-y-10">
      <section>
        <PageHeader title="About" />
        <div className="mt-8 space-y-5 leading-relaxed">
          <p>
            I&apos;m David Pacheco, a Product Manager and former software
            engineer in Cambridge, Massachusetts.
          </p>
          <p>
            I studied electrical engineering and computer science at MIT. At
            Meta, I worked on the 2020 relaunch of Privacy Checkup, then
            co-founded a team and led its engineering on The Re-Entry App, for
            people returning from incarceration. I joined Cadence as an engineer
            in 2022 and moved into product in 2024.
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
