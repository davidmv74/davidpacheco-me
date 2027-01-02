import { XMLParser } from "fast-xml-parser";

/**
 * Looks for what already exists in free, public indexes. Plain code: no model, no key and no cost.
 * Only the search words leave the site. One that doesn't answer is left out.
 */

export type Result = { where: string; title: string; url: string; about: string };

const EACH = 5;
const flat = (text: unknown, max: number) => {
  const s = String(text ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return s.length > max ? s.slice(0, max - 1) + "…" : s;
};

async function get(url: string) {
  const r = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; idea-lookup/1.0)" },
    signal: AbortSignal.timeout(6_000),
    cache: "no-store",
  });
  if (!r.ok) throw new Error(`answered ${r.status}`);
  return r;
}

/** Code and tools, most starred first among the best matches. */
async function github(words: string): Promise<Result[]> {
  const q = encodeURIComponent(words);
  const { items } = await (await get(`https://api.github.com/search/repositories?per_page=${EACH}&q=${q}`)).json();
  return items.map((x: { full_name: string; html_url: string; description: string; stargazers_count: number; pushed_at: string }) => ({
    where: "GitHub",
    title: x.full_name,
    url: x.html_url,
    about: `${flat(x.description, 200)} (${x.stargazers_count} stars, last changed ${x.pushed_at.slice(0, 7)})`,
  }));
}

/** Things people launched, and articles they discussed. */
async function hackerNews(words: string): Promise<Result[]> {
  const q = encodeURIComponent(words);
  const { hits } = await (await get(`https://hn.algolia.com/api/v1/search?tags=story&hitsPerPage=${EACH}&query=${q}`)).json();
  return hits
    .filter((x: { url?: string }) => x.url)
    .map((x: { title: string; url: string; points: number; created_at: string }) => ({
      where: "Hacker News",
      title: flat(x.title, 200),
      url: x.url,
      about: `${x.points} points, ${x.created_at.slice(0, 4)}`,
    }));
}

/** Papers. arXiv asks for no more than one request every three seconds, so it gets only the first search. */
async function arxiv(words: string): Promise<Result[]> {
  const q = words
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map((w) => `all:${encodeURIComponent(w)}`)
    .join("+AND+");
  const xml = await (await get(`https://export.arxiv.org/api/query?sortBy=relevance&max_results=${EACH}&search_query=${q}`)).text();
  const entries = new XMLParser({ isArray: (name) => name === "entry" }).parse(xml).feed?.entry ?? [];
  return entries.map((x: { title: string; id: string; summary: string; published: string }) => ({
    where: "arXiv",
    title: flat(x.title, 200),
    url: x.id.replace("http://", "https://"),
    about: `${String(x.published).slice(0, 4)}. ${flat(x.summary, 220)}`,
  }));
}

export async function lookUp(searches: string[]): Promise<Result[]> {
  const jobs = [...searches.flatMap((s) => [github(s), hackerNews(s)]), ...searches.slice(0, 1).map(arxiv)];
  const seen = new Set<string>();
  return (await Promise.allSettled(jobs))
    .flatMap((job) => (job.status === "fulfilled" ? job.value : []))
    .filter((x) => /^https?:\/\//.test(x.url) && !seen.has(x.url) && seen.add(x.url));
}
