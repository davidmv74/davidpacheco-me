/**
 * Where the private board looks for new things, once a day. All of these are free and public.
 * To add one, add an entry here. Its "id" is stored with everything it brings in, so never reuse one.
 *
 * read: how to take the answer apart (see lib/feeds/read.ts).
 *   rss     one find per entry
 *   digest  a newsletter that lists several calls in one entry
 *   arxiv   the arXiv API
 *   grants  the Grants.gov API
 */
export type Source = {
  id: string;
  name: string;
  kind: "paper" | "news" | "grant" | "call";
  read: "rss" | "digest" | "arxiv" | "grants";
  url: string;
  /** Sent as JSON, for an API that takes a question rather than an address. */
  ask?: object;
  /** For a digest: leave out entries whose title matches this. */
  skip?: string;
};

export const SOURCES: Source[] = [
  {
    // People and computers, computers and society, groups of agents, and power and control systems.
    // arXiv asks for one request every three seconds at most. This is one a day.
    id: "arxiv",
    name: "arXiv",
    kind: "paper",
    read: "arxiv",
    url: "https://export.arxiv.org/api/query?search_query=cat:cs.HC+OR+cat:cs.CY+OR+cat:cs.MA+OR+cat:eess.SY&sortBy=submittedDate&sortOrder=descending&max_results=600",
  },
  { id: "rest-of-world", name: "Rest of World", kind: "news", read: "rss", url: "https://restofworld.org/feed/latest/" },
  {
    id: "tech-review",
    name: "MIT Technology Review",
    kind: "news",
    read: "rss",
    url: "https://www.technologyreview.com/feed/",
  },
  { id: "spectrum", name: "IEEE Spectrum", kind: "news", read: "rss", url: "https://spectrum.ieee.org/feeds/feed.rss" },
  { id: "utility-dive", name: "Utility Dive", kind: "news", read: "rss", url: "https://www.utilitydive.com/feeds/news/" },
  {
    // Only what one person can apply for: 21 is individuals, 99 is anyone.
    id: "grants-gov",
    name: "Grants.gov",
    kind: "grant",
    read: "grants",
    url: "https://api.grants.gov/v1/api/search2",
    ask: { rows: 1000, oppStatuses: "posted", eligibilities: "21|99" },
  },
  {
    id: "practicing-writer",
    name: "The Practicing Writer",
    kind: "call",
    read: "digest",
    url: "https://erikadreifus.substack.com/feed",
  },
  {
    id: "freedom-with-writing",
    name: "Freedom With Writing",
    kind: "call",
    read: "digest",
    url: "https://www.freedomwithwriting.com/freedom/feed/",
    skip: "full time jobs|fiction",
  },
];
