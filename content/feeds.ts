/**
 * Where the private board looks for new things, once a day. All of these are free and public.
 * To add one, add an entry here. Its "id" is stored with everything it brings in, so never reuse one.
 *
 * read: how to take the answer apart (see lib/feeds/read.ts).
 *   rss     one find per entry
 *   digest  a newsletter that lists several calls in one entry
 *   arxiv   the arXiv API
 *   hn         the Hacker News search API
 *   petitions  the UK Parliament petitions list
 */
export type Source = {
  id: string;
  name: string;
  kind: "paper" | "news" | "call" | "post" | "petition";
  read: "rss" | "digest" | "arxiv" | "hn" | "petitions";
  url: string;
  /** More pages of the same list, read one after the other. */
  more?: string[];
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
    // Local reporting from many countries, free to reuse with credit (CC BY).
    id: "global-voices",
    name: "Global Voices",
    kind: "news",
    read: "rss",
    url: "https://globalvoices.org/feed/",
  },
  {
    // People asking or telling something, once at least 30 voted for it and 20 commented. The last two weeks or so.
    id: "hacker-news",
    name: "Hacker News",
    kind: "post",
    read: "hn",
    url: "https://hn.algolia.com/api/v1/search_by_date?tags=ask_hn&numericFilters=points%3E30,num_comments%3E20&hitsPerPage=100",
  },
  {
    // The 100 open petitions with the most signatures, 25 to a page.
    id: "uk-petitions",
    name: "UK petitions",
    kind: "petition",
    read: "petitions",
    url: "https://petition.parliament.uk/petitions.json?state=open",
    more: [2, 3, 4].map((page) => `https://petition.parliament.uk/petitions.json?page=${page}&state=open`),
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
