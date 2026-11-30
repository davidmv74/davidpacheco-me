# Stories

Monthly science fiction stories live here as `.mdx` files, one file per story.

## Adding a story (future)

1. Create `content/stories/<slug>.mdx` (e.g. `the-agents-who-outvoted-us.mdx`).
2. Give it frontmatter: `title`, `date`, `description` (used for the archive
   listing and the page's Open Graph / social preview tags).
3. Write the story in MDX — Markdown plus React components for interactive
   visuals, imported from `components/`.

Note: MDX rendering is intentionally **not wired up yet** in this shell
scaffold. When the first story is ready, add `@next/mdx` (or
`next-mdx-remote`) plus a dynamic route at `app/stories/[slug]/` that reads
this directory, then link the story from the `/stories` archive page.
