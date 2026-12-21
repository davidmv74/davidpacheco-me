# Writing

Short fiction and essays. Every piece is listed in `content/entries.ts`
(kind `"writing"`), which drives the `/writing` page and the home page's
Recent list.

## Adding a piece (future)

1. Create `content/writing/<slug>.mdx` (e.g. `the-agents-who-outvoted-us.mdx`).
2. Give it frontmatter: `title`, `date`, `description` (used for the page's
   Open Graph / social preview tags).
3. Write it in MDX — Markdown plus React components for interactive visuals,
   imported from `components/`.
4. Point its entry in `content/entries.ts` at `/writing/<slug>` and drop
   `status: "coming"`.

Note: MDX rendering is intentionally **not wired up yet**. When the first piece
is ready, add `@next/mdx` (or `next-mdx-remote`) plus a dynamic route at
`app/writing/[slug]/` that reads this directory.

Side projects and hackathon builds go in the same `content/entries.ts` list,
with kind `"project"` or `"hackathon"`; a static build can live under
`public/<name>/`, or on its own subdomain like Credence (credence.davidpacheco.me).
