/**
 * Everything the site houses, in one list: side projects, hackathon entries
 * and writing. /projects and /writing filter it, and the home page shows the
 * most recent entries. Add new work here, newest first.
 */

export type EntryKind = "project" | "hackathon" | "writing";

export type Entry = {
  kind: EntryKind;
  title: string;
  /** One line on what it is. */
  line: string;
  /** Optional smaller print: context, caveats, where it came from. */
  note?: string;
  /** Where it lives. Omit for work that isn't out yet. */
  href?: string;
  /** Set for a link outside the Next app (a static build in public/, or another site). */
  external?: boolean;
  /** Year and month, e.g. "2026-12". Omit for work in development. */
  date?: string;
  /** "coming" shows an "In development" badge and no link. */
  status?: "live" | "coming";
};

export const KIND_LABEL: Record<EntryKind, string> = {
  project: "Side project",
  hackathon: "Hackathon project",
  writing: "Writing",
};

export const ENTRIES: Entry[] = [
  {
    kind: "project",
    title: "Somewhere First",
    line: "Short videos about one new technology in one real place: why it took hold there, and what it would take somewhere else.",
    // The page about it. The site itself is plain static pages on its own subdomain.
    href: "/projects/somewhere-first",
    date: "2026-12",
    status: "live",
  },
  {
    kind: "hackathon",
    title: "Credence",
    line: "A preference and delegation layer that you own: tell it what you like and what AI agents may do for you, and it carries that across the web.",
    note: "An entry to the Open Agentic Web Challenge. Fictional demo data; bring your own model key.",
    // The page about it. Credence itself is served on its own subdomain (its own Vercel
    // project, built in the credence repo), so its stored data and keys are walled off
    // from this site.
    href: "/projects/credence",
    date: "2026-12",
    status: "live",
  },
];

export function entriesOf(...kinds: EntryKind[]): Entry[] {
  return ENTRIES.filter((entry) => kinds.includes(entry.kind));
}

export function formatMonth(date: string): string {
  const [year, month] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}
