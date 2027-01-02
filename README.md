This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Somewhere First

The companion site for the Somewhere First videos lives in `public/somewhere-first`, as plain HTML with its own styles.
`next.config.ts` serves it at https://somewherefirst.davidpacheco.me, and any `name.html` there at `/name`. Pictures, styles and scripts keep their `/somewhere-first/` paths.
The old addresses, `davidpacheco.me/somewhere-first` and the pages under it, forward to the subdomain.
To see it locally, run `npm run dev` and open http://somewherefirst.localhost:3000.

- **New article:** add `name.html`, put its pictures in a folder of the same name, and make it the big link on `index.html`, with older stories listed below it. Add its address to `app/sitemap.ts`. The article styles and `article.js` are already here.
- **Show the video:** put its YouTube id in `data-youtube` on the article. The player and the time buttons switch on. Until then the picture links to the channel.
- **Header and footer:** the same on every page. Credits for one story go in its "Check every line" section, not the footer.
- **Visitor counts:** every page needs the `/_vercel/insights/script.js` line in its head, or Vercel Web Analytics won't count it. The rest of the site gets this from `app/layout.tsx`.

## The private board

`/ideas` is a board for one person, behind a password. Its name is in `content/ideas.ts`. The menu shows its tab only on a device that has signed in.
This repo is public, so cards, passwords and database addresses never go in it, in commits, pull requests or screenshots.

- **Settings:** two variables in Vercel. `DATABASE_URL` is the Postgres address for the `workshop_app` login. `IDEAS_PASSWORD` is the password, at least 12 characters. Changing either one signs every device out. Without them the page says sign-in isn't set up, and nothing else changes.
- **Database:** the tables are in `db/schema.sql`, then `db/feeds.sql`, then `db/sorting.sql`, `db/talk.sql`, `db/remarks.sql` and `db/sparks.sql`. Run each once, in that order, then give `workshop_app` a password.
- **Inbox:** once a day the site checks the free feeds in `content/feeds.ts`. Code drops what is certainly no use (repeats, deadlines under two weeks away, funding announcements, old entries) and a decision model on OpenRouter ranks the rest by how well they fit the topics saved on the board. It only ranks: nothing is dropped on its word. The board shows the top 20. The topics live in the database, never here.
  - **Settings:** run `db/feeds.sql` and `db/sorting.sql` once, and set `CRON_SECRET` in Vercel, at least 16 letters and numbers. `vercel.json` has the schedule. It runs only on the live site. Elsewhere, use "Check now" in the Inbox.
  - **Model:** set `OPENROUTER_API_KEY` in Vercel. Without it, finds are ranked by topics alone. The model and its question are in `lib/feeds/question.ts`. Changing either sorts everything waiting again at the next check, for about $0.00004 a find.
  - **Add a feed:** add one entry to `content/feeds.ts`. Check its terms allow it first.
  - **Checks:** `npm run test:feeds` covers reading, filtering, ranking and the question the model gets. A feed that stops working says so in the Inbox.
- **Sparks:** once a day the board makes one by itself: two finds to read, one close to your topics and one from a different field, and a question that links them. They are at the top of the Inbox, and there is nothing to rate. What you say about one works like a remark on a card, so it can grow into an idea. Only the newest three show, and older ones leave by themselves unless you answered them.
  - **How one is made:** code picks up to 16 near finds (a fit of 75% or more) and 18 distant ones (news with a fit under 50% that matches none of your topics), none used before. The chat's model (`TALK_MODEL`) then picks a pair and writes the question, in one request. Code turns down an answer that names something not on the lists or has a number the article doesn't.
  - **When:** on the live site, after the daily check. Opening the board also makes the day's spark if there isn't one, and checks the feeds first if that hasn't happened for 26 hours. That is how it works on a preview, which has no schedule.
  - **Settings:** run `db/sparks.sql` once. It needs `OPENROUTER_API_KEY`. Without it there are no sparks, and nothing else changes.
  - **Try it:** `npm run try:spark -- <model> <file>` makes a few from a file kept outside this repo. The instructions are in `lib/spark-prompt.ts`.
- **Talk it through:** every card has a conversation with an AI model, reached through OpenRouter. The model gets the card, the last 30 messages, and up to 40 things you said about other cards, newest first. It doesn't get the other ideas themselves. When you ask what exists, it looks that up and links what it found. When something you say holds a better idea than the card, it offers that idea. You can save it as a new idea, which shows the words it grew from, or put it on the card. Nothing changes until you press one. Conversations are kept in the database.
  - **Settings:** run `db/talk.sql` and `db/remarks.sql` once, and set `OPENROUTER_API_KEY` in Vercel.
  - **Looking things up:** plain code asks free indexes first (GitHub, Hacker News and arXiv, in `lib/lookup.ts`). Then the model may search the web once, for $0.001. An address that no search found is taken out before you see it.
  - **Change the model:** it is one line, `TALK_MODEL` in `content/ideas.ts`. To compare models on made-up ideas first, run `npm run try:talk -- <model> <model>` with the key in `.env`. Its `--remarks` option tries real remarks from a file outside this repo.
  - **Privacy:** the conversation and your remarks only go to hosts that don't store or train on what they are sent (`data_collection: "deny"` in `lib/openrouter.ts`). Many free models have no such host, so they won't answer. Search words go to the free indexes and to Parallel, the web search.
  - **Checks:** `npm run test:talk` covers what is sent and how answers are read.
- **Add a room:** add one entry to `components/station/rooms.ts`. Never reuse or renumber a `step`, or saved cards end up in the wrong room.
- **Check that it's private:** `BASE_URL=https://davidpacheco.me npm run test:private` tries every way in without a password. On localhost, with both settings given, it also checks signing in and saving.
