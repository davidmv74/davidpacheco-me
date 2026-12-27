import type { Metadata } from "next";
import OpenProject from "@/components/OpenProject";
import PageHeader from "@/components/PageHeader";
import Screenshot from "@/components/Screenshot";
import { ENTRIES } from "@/content/entries";

// Plain static pages in public/somewhere-first, served on their own subdomain (see next.config.ts).
const SITE = "https://somewherefirst.davidpacheco.me";
const entry = ENTRIES.find((e) => e.title === "Somewhere First")!;

const SHARE_IMAGE = {
  url: "/somewhere-first/share.png",
  width: 1200,
  height: 630,
  alt: "Everything new happens somewhere first.",
};

export const metadata: Metadata = {
  title: "Somewhere First",
  description: entry.line,
  openGraph: {
    title: "Somewhere First — David Pacheco",
    description: entry.line,
    url: "https://davidpacheco.me/projects/somewhere-first",
    type: "article",
    images: [SHARE_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: "Somewhere First — David Pacheco",
    description: entry.line,
    images: [SHARE_IMAGE.url],
  },
};

const LINK =
  "underline decoration-accent/50 underline-offset-4 transition-colors hover:decoration-accent";

export default function SomewhereFirstPage() {
  return (
    <article>
      <PageHeader title="Somewhere First">{entry.line}</PageHeader>
      <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-4">
        <OpenProject href={SITE} name="Somewhere First" />
        <div className="flex gap-6">
          <a href="https://www.youtube.com/@somewherefirst" target="_blank" rel="noreferrer" className={LINK}>
            YouTube
          </a>
          <a href="https://www.tiktok.com/@somewherefirst" target="_blank" rel="noreferrer" className={LINK}>
            TikTok
          </a>
        </div>
      </div>

      <div className="mt-12">
        <Screenshot
          first
          wide={{ src: "/projects/somewhere-first/pix-wide.png", width: 2360, height: 1500 }}
          phone={{ src: "/projects/somewhere-first/pix-phone.png", width: 780, height: 1540 }}
          alt="The first story's page: Brazil made 331 million payments in one day. Below it, the idea to keep, the evidence and the video."
          caption="The first story: Pix, the payment system built by Brazil's central bank."
        />
      </div>

      <div className="mt-12 space-y-6 leading-relaxed">
        <p>
          Everything new happens somewhere first. A launch tells you what a company hopes will
          happen. A place where people already use something shows you what does.
        </p>
        <p>
          Each video takes one technology in one real place and asks two questions: why did it take
          hold there, and what would it take to work somewhere else? The first is about{" "}
          <a href={`${SITE}/pix-brazil`} className={LINK}>
            Pix in Brazil
          </a>
          , which handled 331 million payments on December 18, 2026.
        </p>
        <p>
          The videos run under a minute and a half, and each one comes with a page. The page links
          every line of the narration to its source, and says what the evidence doesn&rsquo;t show.
        </p>
        <div className="py-6">
          <Screenshot
            wide={{ src: "/projects/somewhere-first/rules-wide.png", width: 2360, height: 1276 }}
            phone={{ src: "/projects/somewhere-first/rules-phone.png", width: 780, height: 2148 }}
            alt="Three switches beside a drawing of banks connected to Pix. The mandate is switched off, and half of the banks have dropped out."
            caption="Something to try on the Pix page: switch off the rule that big banks must join, and some of them drop out."
          />
        </div>
        <p>
          The graphics are drawn in code, the narration is an AI voice and the music is
          AI-generated.
        </p>
      </div>

      <footer className="mt-12 border-t border-hairline pt-10">
        <OpenProject href={SITE} name="Somewhere First" />
      </footer>
    </article>
  );
}
