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
        <PageHeader eyebrow="The longer story" title="About" />
        <div className="mt-8 space-y-5 leading-relaxed">
          <p>
            I&apos;m David Pacheco, a product manager and former software
            engineer in Cambridge, Massachusetts.
          </p>
          <p>
            I studied computer science at MIT, co-founded a team inside
            Meta&apos;s New Product Experimentation group, and then joined
            Cadence as an engineer before moving into product. I&apos;ve spent
            the last several years building healthcare technology that grew from
            hundreds of patients to more than a hundred thousand, which tends to
            change how you think about the systems you ship: the edge cases are
            people.
          </p>
          <p>
            This site is the other half of that thinking, and the home for
            everything I make outside the day job: side projects, things I build
            at hackathons, and eventually writing. Most of it circles the same
            question: what happens when AI systems start acting in the world on
            our behalf.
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
