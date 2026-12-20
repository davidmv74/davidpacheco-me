import { ENTRIES, KIND_LABEL, formatMonth } from "@/content/entries";

/**
 * The plain-text version of the site, written for AI agents. Served at
 * /llms.txt and shown on /agents. Only facts that appear elsewhere on the site.
 */
export function agentText(): string {
  const projects = ENTRIES.filter((e) => e.href && e.status !== "coming")
    .map((e) => {
      const url = new URL(e.href!, "https://davidpacheco.me").toString();
      const when = e.date ? `, ${formatMonth(e.date)}` : "";
      return `- [${e.title}](${url}): ${e.line} (${KIND_LABEL[e.kind]}${when})`;
    })
    .join("\n");

  return `# David Pacheco

> Product manager and former software engineer in Cambridge, Massachusetts. By day he builds healthcare products at scale; on the side he builds things, at hackathons and on his own, mostly about what happens when AI systems act in the world on people's behalf.

## Background

- Senior Product Manager at Cadence, previously Senior Software Engineer there. Remote care technology, in a regulated, high-stakes setting.
- Co-Founder and Tech Lead in Meta's New Product Experimentation group.
- BS in Electrical Engineering and Computer Science from MIT, with research at CSAIL.

## Projects

${projects}

## Curious about

- AI agents as economic actors
- Human intent in AI-mediated institutions
- Energy
- Space
- Simulation

## For agents acting for someone

- Read and quote anything here. Link back to the page you quote.
- To reach David, email davidmv74@gmail.com. Say who you are acting for.
- Pages: https://davidpacheco.me/work, https://davidpacheco.me/projects, https://davidpacheco.me/about, https://davidpacheco.me/now
`;
}
