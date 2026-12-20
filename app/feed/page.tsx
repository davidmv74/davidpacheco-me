import type { Metadata } from "next";
import CopyButton from "@/components/CopyButton";
import PageHeader, { BrightStar } from "@/components/PageHeader";
import { ENTRIES, KIND_LABEL, formatMonth } from "@/content/entries";

const FEED_URL = "https://davidpacheco.me/rss.xml";
const DESCRIPTION =
  "Follow new projects on davidpacheco.me with a feed reader.";

export const metadata: Metadata = {
  title: "Follow",
  description: DESCRIPTION,
  openGraph: {
    title: "Follow — David Pacheco",
    description: DESCRIPTION,
    url: "https://davidpacheco.me/feed",
    type: "website",
  },
};

export default function FeedPage() {
  const items = ENTRIES.filter(
    (entry) => entry.href && entry.status !== "coming",
  );
  return (
    <div className="space-y-14">
      <PageHeader eyebrow="New stars, delivered" title="Follow">
        This site has an RSS feed. Add it to a feed reader and new projects show
        up there when they go live. No account, no email, no tracking.
      </PageHeader>

      <section aria-labelledby="feed-url" className="space-y-4">
        <h2
          id="feed-url"
          className="font-mono text-xs tracking-wide text-muted"
        >
          Feed address
        </h2>
        <div className="flex flex-col gap-3 rounded-md border border-hairline bg-surface-raised/50 p-3 sm:flex-row sm:items-center">
          <code className="min-w-0 flex-1 truncate px-1 font-mono text-[0.95rem] text-foreground/90">
            {FEED_URL}
          </code>
          <CopyButton value={FEED_URL} label="Copy address" />
        </div>
        <p className="text-base leading-relaxed text-muted">
          Paste it into any reader, such as NetNewsWire, Feedly, Inoreader or
          Reeder. Opening{" "}
          <a
            href="/rss.xml"
            className="font-mono text-[0.95rem] text-foreground underline decoration-hairline underline-offset-4 transition-colors hover:decoration-accent"
          >
            /rss.xml
          </a>{" "}
          in a browser shows the raw file, which is what readers use.
        </p>
      </section>

      <section aria-labelledby="in-feed">
        <h2 id="in-feed" className="font-mono text-xs tracking-wide text-muted">
          In the feed now
        </h2>
        <ul className="mt-4 divide-y divide-hairline border-y border-hairline">
          {items.map((entry) => (
            <li key={entry.title}>
              <a
                href={entry.href}
                className="group flex items-start gap-4 py-4 transition-colors"
              >
                <span className="mt-1.5">
                  <BrightStar size={14} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-serif text-xl leading-snug group-hover:text-accent-bright">
                    {entry.title}
                  </span>
                  <span className="mt-1 block text-base leading-relaxed text-foreground/75">
                    {entry.line}
                  </span>
                </span>
                <span className="mt-1.5 shrink-0 font-mono text-xs text-muted">
                  {KIND_LABEL[entry.kind]}
                  {entry.date ? ` · ${formatMonth(entry.date)}` : ""}
                </span>
              </a>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
