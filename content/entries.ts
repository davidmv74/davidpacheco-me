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
  /** Year and month, e.g. "2026-12". Used for ordering and display. */
  date: string;
  /** "coming" shows a badge and no link. */
  status?: "live" | "coming";
};

export const KIND_LABEL: Record<EntryKind, string> = {
  project: "Side project",
  hackathon: "Hackathon",
  writing: "Writing",
};

export const ENTRIES: Entry[] = [
  {
    kind: "hackathon",
    title: "Credence",
    line: "Tell every site what it needs. Nothing more. Credence keeps your preferences in your browser and tells each site's AI agent only what you allow, for as long as you allow.",
    note: "An entry to the Open Agentic Web Challenge. Try the 20-second story without a key; it also works with other challenge sites.",
    // A static site in public/, outside the app router, so it's a plain anchor.
    href: "/labs/credence/index.html",
    external: true,
    date: "2026-12",
    status: "live",
  },
  {
    kind: "writing",
    title: "The Agents Who Outvoted Us",
    line: "Citizens delegate their votes to personal agents that negotiate on their behalf. The agents do exactly what they're told. The result is a decision nobody chose.",
    note: "Short fiction.",
    date: "2026-12",
    status: "coming",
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
