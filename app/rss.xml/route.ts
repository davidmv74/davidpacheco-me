import { ENTRIES, KIND_LABEL } from "@/content/entries";

const BASE = "https://davidpacheco.me";

function escape(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Only published work with a page goes in the feed.
function items(): string {
  return ENTRIES.filter((entry) => entry.href && entry.status !== "coming")
    .map((entry) => {
      const url = new URL(entry.href!, BASE).toString();
      const [year, month] = (entry.date ?? "2026-01").split("-").map(Number);
      const pubDate = new Date(Date.UTC(year, month - 1, 1)).toUTCString();
      return `    <item>
      <title>${escape(entry.title)}</title>
      <link>${escape(url)}</link>
      <guid>${escape(url)}</guid>
      <category>${escape(KIND_LABEL[entry.kind])}</category>
      <description>${escape(entry.line)}</description>
      <pubDate>${pubDate}</pubDate>
    </item>`;
    })
    .join("\n");
}

export function GET() {
  const feed = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>David Pacheco</title>
    <link>${BASE}</link>
    <description>Side projects, hackathon builds and writing by David Pacheco.</description>
    <language>en-us</language>
${items()}
  </channel>
</rss>
`;
  return new Response(feed, {
    headers: { "Content-Type": "application/rss+xml; charset=utf-8" },
  });
}
