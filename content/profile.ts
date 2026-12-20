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

- Cadence (May 2022 to now): Senior Product Manager, Growth, since August 2024; Senior Software Engineer before that. Cadence is a clinical AI company that automates the treatment of chronic disease for older adults, in partnership with health systems. He joined at Series B; Cadence raised a $100M Series C in June 2026 (https://www.cadence.care/post/cadence-raises-100m-series-c-led-by-spark-capital-to-automate-chronic-care).
- Meta / Facebook (September 2019 to May 2022): Software Engineer on the Privacy team, including the revamped Privacy Checkup in early 2020; member of the Inclusive Product Council; then, from January 2021, Co-Founder and Tech Lead of a New Product Experimentation team building The Re-Entry App, for returning citizens and formerly incarcerated people.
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
