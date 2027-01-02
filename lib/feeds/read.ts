import { XMLParser } from "fast-xml-parser";
import type { Source } from "@/content/feeds";

/**
 * Takes a feed's answer apart, drops what is certainly no use, and scores the rest.
 * Plain code on plain text: no network, no database and no model. Tested in tests/feeds.test.mjs.
 */

export type Find = {
  /** The same thing always gets the same key, whichever day it turns up. */
  key: string;
  title: string;
  /** Plain text, or "" when the feed gives none. */
  summary: string;
  url: string;
  /** Days, as "2027-01-31". */
  published: string | null;
  closes: string | null;
};

const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", hellip: "…", mdash: "—", ndash: "–",
  rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", eacute: "é", bull: "•", shy: "", copy: "©", reg: "®", trade: "™",
};
const decode = (s: string) =>
  s.replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|([a-z]+));/gi, (all, dec, hex, name) => {
    if (name) return ENTITIES[name.toLowerCase()] ?? all;
    const code = dec ? Number(dec) : parseInt(hex, 16);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
  });
const squeeze = (s: string) => s.replaceAll("\0", "").replace(/\s+/g, " ").trim();
/** Plain text from HTML. The board escapes it again before showing it. */
const plain = (html: string) =>
  squeeze(decode(html.replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, " ").replace(/<[^>]*>/g, " ")));
const cut = (s: string, max: number) => (s.length > max ? s.slice(0, max - 1).replace(/\s+\S*$/, "") + "…" : s);

/** One address for one page: no tracking, no "www", no trailing slash. Null if it isn't a web address. */
export function linkKey(url: string): string | null {
  try {
    const u = new URL(url);
    if (!/^https?:$/.test(u.protocol)) return null;
    for (const k of [...u.searchParams.keys()]) if (/^utm_|^(fbclid|gclid|ref)$/i.test(k)) u.searchParams.delete(k);
    return u.host.replace(/^www\./, "") + u.pathname.replace(/\/+$/, "") + u.search;
  } catch {
    return null;
  }
}
/** The address to open: as given, without the tracking. */
function cleanLink(url: string) {
  const u = new URL(url);
  for (const k of [...u.searchParams.keys()]) if (/^utm_/i.test(k)) u.searchParams.delete(k);
  return u.href;
}

const iso = (y: number, m: number, d: number) => {
  const day = new Date(Date.UTC(y, m - 1, d));
  return day.getUTCMonth() === m - 1 && day.getUTCDate() === d ? day.toISOString().slice(0, 10) : null;
};
const dayOf = (text: unknown) => {
  const at = new Date(String(text ?? ""));
  return Number.isNaN(+at) ? null : at.toISOString().slice(0, 10);
};
export const addDays = (day: string, n: number) => new Date(Date.parse(day) + n * 86_400_000).toISOString().slice(0, 10);

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH = "(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?";
const DATE = new RegExp(
  `(?<y1>20\\d\\d)-(?<m1>\\d\\d)-(?<d1>\\d\\d)|\\b(?<m2>\\d{1,2})/(?<d2>\\d{1,2})/(?<y2>20\\d\\d)` +
    `|\\b(?<m3>${MONTH})\\s+(?<d3>\\d{1,2})(?:\\s?(?:st|nd|rd|th))?\\b(?:,?\\s+(?<y3>20\\d\\d))?` +
    `|\\b(?<d4>\\d{1,2})(?:\\s?(?:st|nd|rd|th))?\\s+(?<m4>${MONTH})(?:,?\\s+(?<y4>20\\d\\d))?`,
  "i",
);
/** The date that follows the word "deadline". With no year, it is the first such day after the listing came out. */
export function deadlineIn(text: string, published: string): string | null {
  const after = text.match(/\b(?:deadlines?|due|closes|closing date)\b(.{0,90})/i)?.[1];
  const g = after?.match(DATE)?.groups;
  if (!g) return null;
  const month = (s: string) => MONTHS.indexOf(s.slice(0, 3).toLowerCase()) + 1;
  if (g.y1) return iso(+g.y1, +g.m1, +g.d1);
  if (g.y2) return iso(+g.y2, +g.m2, +g.d2);
  const m = month(g.m3 ?? g.m4),
    d = Number(g.d3 ?? g.d4),
    y = Number(g.y3 ?? g.y4 ?? 0);
  if (y) return iso(y, m, d);
  const thisYear = iso(+published.slice(0, 4), m, d);
  return thisYear && thisYear < published ? iso(+published.slice(0, 4) + 1, m, d) : thisYear;
}

type Node = Record<string, unknown>;
const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@",
  // Everything stays text: a title that is only a number must not turn into one.
  parseTagValue: false,
  // Entities are decoded here instead, once for XML and once for the HTML inside it.
  processEntities: false,
  isArray: (name) => name === "item" || name === "entry",
});
/** A tag's text, whether or not it has attributes. Text outside CDATA still has its entities. */
const text = (v: unknown): string => {
  const one = Array.isArray(v) ? v[0] : v;
  return one && typeof one === "object" ? text((one as Node)["#text"]) : decode(String(one ?? ""));
};

/** Cleans up one find, or gives nothing if it has no name or no address. */
function make(f: { title: string; summary: string; url: string; published: string | null; closes?: string | null; key?: string }): Find[] {
  const key = linkKey(f.url.trim()),
    title = cut(plain(f.title), 300);
  if (!key || !title) return [];
  return [
    {
      key: f.key ?? key,
      title,
      summary: cut(plain(f.summary), 2000),
      url: cleanLink(f.url.trim()),
      published: f.published,
      closes: f.closes ?? null,
    },
  ];
}

function channelItems(body: string) {
  const channel = (parser.parse(body) as { rss?: { channel?: Node } }).rss?.channel;
  if (!channel) throw new Error("is not an RSS feed any more");
  return (channel.item as Node[]) ?? [];
}

function rss(body: string): Find[] {
  return channelItems(body).flatMap((item) =>
    make({
      title: text(item.title),
      summary: text(item.description) || text(item["content:encoded"]),
      url: text(item.link),
      published: dayOf(text(item.pubDate)),
    }),
  );
}

/** One entry lists many calls. Each has its own heading, list item or paragraph, with a deadline and a link. */
function digest(body: string, skip: string | undefined, today: string): Find[] {
  return channelItems(body).flatMap((item) => {
    if (skip && new RegExp(skip, "i").test(text(item.title))) return [];
    const published = dayOf(text(item.pubDate)),
      html = text(item["content:encoded"]),
      // Without headings, a paragraph can hold several calls, each starting with a bold name on a new line.
      parts = html.split(/<h3\b/i.test(html) ? /(?=<h3\b)/i : /(?=<(?:li|p)\b)|<br\s*\/?>\s*(?=<strong\b)/i);
    return parts.flatMap((part) => {
      const words = plain(part),
        closes = deadlineIn(words, published ?? today),
        link = [...part.matchAll(/<a\b[^>]*?\bhref="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)].find((a) => plain(a[2]));
      if (!closes || !link) return [];
      const heading = plain(part.match(/<h3\b[^>]*>([\s\S]*?)<\/h3>/i)?.[1] ?? ""),
        firstLine = /^(?:\s*<(?:li|p)\b[^>]*>)*\s*<strong\b/i.test(part) ? plain(part.split(/<br\b/i)[0]) : "",
        // A link that says "here", or carries on a sentence, is no name.
        bold = firstLine && plain(part.match(/<strong\b[^>]*>([\s\S]*?)<\/strong>/i)?.[1] ?? ""),
        named =
          heading ||
          [firstLine, bold, plain(link[2])].find((t) => t.length > 12 && t.length < 160 && !/^\p{Ll}/u.test(t) && !/deadline/i.test(t)),
        title = (named || cut(words, 120)).replace(/^[–—\s]+|[:.]$/g, ""),
        url = decode(link[1]);
      return make({
        title,
        summary: named && words.startsWith(named) ? words.slice(named.length) : words,
        url,
        published,
        closes,
        // The same page can hold a new call next year.
        key: `${linkKey(url)} ${closes}`,
      });
    });
  });
}

function arxiv(body: string): Find[] {
  const feed = (parser.parse(body) as { feed?: Node }).feed;
  if (!feed) throw new Error("sent something unexpected");
  return ((feed.entry as Node[]) ?? []).flatMap((entry) => {
    const id = text(entry.id).match(/arxiv\.org\/abs\/(.+?)(?:v\d+)?$/)?.[1];
    // arXiv sends its errors as an entry of their own.
    if (!id) throw new Error("answered with an error");
    return make({
      key: `arxiv:${id}`,
      title: text(entry.title),
      summary: text(entry.summary),
      url: `https://arxiv.org/abs/${id}`,
      published: dayOf(text(entry.published)),
    });
  });
}

/** A rough size, so a popular complaint can be told from a lonely one. It is not updated later. */
const count = (n: unknown, what: string) => `${Number(n ?? 0).toLocaleString("en-US")} ${what} when found.`;

function hackerNews(body: string): Find[] {
  const { hits } = JSON.parse(body) as { hits?: Record<string, unknown>[] };
  if (!Array.isArray(hits)) throw new Error("sent something unexpected");
  return hits.flatMap((hit) =>
    /^\d+$/.test(String(hit.objectID))
      ? make({
          key: `hn:${hit.objectID}`,
          title: String(hit.title ?? ""),
          summary: `${count(hit.num_comments, "comments")} ${hit.story_text ?? ""}`,
          url: `https://news.ycombinator.com/item?id=${hit.objectID}`,
          published: dayOf(hit.created_at),
        })
      : [],
  );
}

function petitions(body: string): Find[] {
  const { data } = JSON.parse(body) as { data?: { id?: unknown; attributes?: Record<string, unknown> }[] };
  if (!Array.isArray(data)) throw new Error("sent something unexpected");
  // It closes too, but that is the signers' deadline and not yours, so it isn't kept as one.
  return data.flatMap(({ id, attributes: a }) =>
    a && /^\d+$/.test(String(id))
      ? make({
          key: `petition:${id}`,
          title: escapeHtml(a.action),
          summary: `${count(a.signature_count, "signatures")} ${escapeHtml(a.background)} ${escapeHtml(a.additional_details)}`,
          url: `https://petition.parliament.uk/petitions/${id}`,
          published: dayOf(a.opened_at),
        })
      : [],
  );
}
/** For text that isn't HTML, so that "<" in it survives being turned into plain text. */
const escapeHtml = (v: unknown) => String(v ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;");

/** Everything in one answer, each thing once. Throws if the answer isn't what the source normally sends. */
export function readSource(source: Source, body: string, today: string): Find[] {
  const finds =
    source.read === "arxiv"
      ? arxiv(body)
      : source.read === "hn"
        ? hackerNews(body)
        : source.read === "petitions"
          ? petitions(body)
          : source.read === "digest"
          ? digest(body, source.skip, today)
          : rss(body);
  return [...new Map(finds.map((f) => [f.key, f])).values()];
}

const FUNDING =
  /\b(raises?|raised|secures?|lands?|closes?|bags?)\b.{0,40}([$€£₹]\s?\d|\b(seed|series [a-h]|funding)\b)|\b(seed|series [a-h]|funding) round\b|\bvaluation\b/i;

/** Why a find can be dropped for certain, or null. Anything that takes judgment is ranked instead. */
export function ruleAgainst(find: Find, kind: Source["kind"], today: string, have: Set<string>): string | null {
  if (have.has(linkKey(find.url)!)) return "You already have a card with this link";
  if (find.closes && find.closes < addDays(today, 14)) return "Under two weeks left";
  if (kind === "news" && FUNDING.test(find.title)) return "Funding announcement";
  // A feed's first visit can bring in old entries. A call stays good until it closes, and a petition runs for months.
  if (find.published && find.published < addDays(today, find.closes || kind === "petition" ? -365 : kind === "call" ? -60 : -14))
    return "Too old";
  return null;
}

const words = (s: string) => ` ${s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
const has = (text: string, topic: string) => text.includes(topic) || text.includes(topic.slice(0, -1) + "s ");

/** Two points for a topic in the title, one for a topic in the summary only. */
export function scoreFind(find: Pick<Find, "title" | "summary">, topics: string[]) {
  const title = words(find.title),
    summary = words(find.summary),
    matched = topics.filter((t) => words(t).trim() && (has(title, words(t)) || has(summary, words(t))));
  return { matched, score: matched.reduce((n, t) => n + (has(title, words(t)) ? 2 : 1), 0) };
}
