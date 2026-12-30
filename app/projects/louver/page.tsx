import type { Metadata } from "next";
import { Fragment, type ReactNode } from "react";
import OpenProject from "@/components/OpenProject";
import PageHeader from "@/components/PageHeader";
import Screenshot from "@/components/Screenshot";
import { LOUVER_ESSAY } from "@/content/louver";
import { ENTRIES } from "@/content/entries";

const LOUVER_URL = "https://louver.davidpacheco.me/";
const entry = ENTRIES.find((e) => e.title === "Louver")!;

const SHARE_IMAGE = {
  url: "/projects/louver/about-you-wide.png",
  width: 2360,
  height: 1366,
  alt: "What Louver knows about an example person, sorted by who gets to hear it.",
};

export const metadata: Metadata = {
  title: "Louver",
  description: entry.line,
  openGraph: {
    title: "Louver — David Pacheco",
    description: entry.line,
    url: "https://davidpacheco.me/projects/louver",
    type: "article",
    images: [SHARE_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: "Louver — David Pacheco",
    description: entry.line,
    images: [SHARE_IMAGE.url],
  },
};

/** Turns [text](url) into links and leaves the rest of the paragraph as written. */
function withLinks(text: string): ReactNode[] {
  return text.split(/(\[[^\]]+\]\([^)]+\))/).map((part, i) => {
    const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    return link ? (
      <a
        key={i}
        href={link[2]}
        target="_blank"
        rel="noreferrer"
        className="underline decoration-accent/50 underline-offset-4 transition-colors hover:decoration-accent"
      >
        {link[1]}
      </a>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    );
  });
}

/** Screenshots inside the essay, each after the paragraph that starts with these words. */
const FIGURES: { after: string; figure: ReactNode }[] = [
  {
    after: "Louver aims to accomplish this",
    figure: (
      <Screenshot
        wide={{ src: "/projects/louver/about-you-wide.png", width: 2360, height: 1366 }}
        phone={{ src: "/projects/louver/about-you-phone.png", width: 800, height: 2144 }}
        alt="Louver's page of what it knows about an example person, in three groups: Never leaves, Agents you allow, and Any trusted agent."
        caption="What Louver knows about an example person, sorted by who gets to hear it. The facts are made up."
      />
    ),
  },
  {
    after: "What surprised me most",
    figure: (
      <Screenshot
        narrow
        wide={{ src: "/projects/louver/trip.png", width: 920, height: 1942 }}
        alt="Louver's window beside a demo travel site. The travel desk heard that the person lives in Cambridge, MA and likes jazz. Louver checked each trip against a $600 budget, which the travel desk never sees."
        caption="Louver's own window, opened by a demo travel site. The site can't tell that there is a budget."
      />
    ),
  },
];

export default function LouverPage() {
  return (
    <article>
      <PageHeader title="Louver">{entry.line}</PageHeader>
      <p className="mt-7">
        <OpenProject href={LOUVER_URL} name="Louver" />
      </p>

      <div className="mt-12">
        <Screenshot
          first
          wide={{ src: "/projects/louver/party-chats-wide.png", width: 2104, height: 994 }}
          phone={{ src: "/projects/louver/party-chats-phone.png", width: 780, height: 1684 }}
          alt="Two example chats with a shopping agent. Share nothing: asked for party clothes, it offers bestsellers, what everyone gets. Share everything: told about a sister's surprise party, a size and a $300 limit, it finds a blazer that fits, but the shop now knows the top price, and knew about the party before the sister did."
          caption="Two made-up chats from the Louver site: the choice agents leave us today."
        />
      </div>

      <div className="mt-12 space-y-6 leading-relaxed">
        {LOUVER_ESSAY.map((paragraph) => {
          const figure = FIGURES.find((f) => paragraph.startsWith(f.after))?.figure;
          return (
            <Fragment key={paragraph}>
              <p>{withLinks(paragraph)}</p>
              {figure && <div className="py-6">{figure}</div>}
            </Fragment>
          );
        })}
      </div>

      <footer className="mt-12 border-t border-hairline pt-10">
        <OpenProject href={LOUVER_URL} name="Louver" />
      </footer>
    </article>
  );
}
