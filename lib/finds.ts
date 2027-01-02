import "server-only";
import { SOURCES } from "@/content/feeds";
import { CardError } from "@/lib/cards";
import { db, transaction } from "@/lib/db";
import { checkFeeds, readTopics, saveTopics } from "@/lib/feeds/run";
import { WAITING } from "@/lib/feeds/sort";
import { modelReady } from "@/lib/openrouter";
import { roundDue } from "@/lib/sparks";

/** The Inbox on the private board: what the feeds brought in, and what you said about it. */

const SHOWN = 20;

const nameOf = (id: string) => SOURCES.find((s) => s.id === id)?.name ?? id;

type Row = {
  id: number;
  source: string;
  kind: string;
  title: string;
  summary: string;
  url: string;
  published: string | null;
  closes: string | null;
  matched: string[];
};

export async function readInbox() {
  const [finds, left, checks, topics, due] = await Promise.all([
    // The best of each kind in turn, so that papers can't fill the list. What fits badly comes last.
    // The model's answer decides the order. Until it has one, a find is ranked by the topics it mentions.
    // Calls wait until they close, everything else for two weeks.
    db().query<Row & { fit: number | null; waiting: number; unsorted: number }>(
      `select id, source, kind, title, summary, url, published::text, closes::text, matched, fit,
         count(*) over ()::int as waiting, count(*) filter (where fit is null) over ()::int as unsorted
       from (select *, row_number() over (partition by kind order by fit desc nulls last, score desc, published desc nulls last, id) as place
         from finds left join find_fits on find_id = id where ${WAITING}) f
       order by coalesce(fit < 0.5, score = 0), place, fit desc nulls last, score desc, id limit $1`,
      [SHOWN],
    ),
    db().query<{ rule: string; n: number }>(
      `select rule, count(*)::int as n from finds
       where rule is not null and first_seen > now() - interval '7 days' group by rule order by n desc`,
    ),
    db().query<{ source: string; at: Date; problem: string | null }>(
      "select distinct on (source) source, at, problem from feed_checks order by source, at desc",
    ),
    readTopics(),
    roundDue(),
  ]);
  return {
    finds: finds.rows.map((f) => ({ ...f, id: String(f.id), source: nameOf(f.source), waiting: undefined, unsorted: undefined })),
    waiting: finds.rows[0]?.waiting ?? 0,
    unsorted: modelReady() ? (finds.rows[0]?.unsorted ?? 0) : 0,
    left: left.rows,
    checked: Math.max(0, ...checks.rows.map((c) => c.at.getTime())),
    problems: checks.rows
      .filter((c) => c.problem && SOURCES.some((s) => s.id === c.source))
      .map((c) => `${nameOf(c.source)} ${c.problem}.`),
    topics,
    due,
  };
}

/** "kept" makes a card, "no" puts it away, and null undoes either. */
export async function answerFind(id: number, input: unknown) {
  const answer = (input as { answer?: unknown } | null)?.answer;
  if (answer !== "kept" && answer !== "no" && answer !== null) throw new CardError("That change couldn’t be read.");
  await transaction(async (client) => {
    const { rows } = await client.query<Row & { answer: string | null; item_id: number | null }>(
      "select *, closes::text from finds where id = $1 for update",
      [id],
    );
    const find = rows[0];
    if (!find) throw new CardError("That one is gone.", 404);
    if (find.answer === answer) return;
    if (find.answer && answer) throw new CardError("You already answered this one.", 409);
    let item: number | null = null;
    if (answer === "kept") {
      const call = find.kind === "call";
      const made = await client.query<{ id: number }>(
        `insert into items (title, note, url, source, line, step, status, due, sparked_by)
         values ($1, $2, $3, 'feed', $4, 0, $5, $6, $7) on conflict do nothing returning id`,
        [find.title, find.summary, find.url, call ? "writing" : "ideas", call ? "active" : "forming", find.closes, nameOf(find.source)],
      );
      if (!made.rows[0]) throw new CardError("You already have a card with this name or link.", 409);
      item = made.rows[0].id;
    } else if (find.answer === "kept" && find.item_id) {
      // Only while the card is untouched. After that it is yours, and is archived like any other.
      const gone = await client.query("delete from items where id = $1 and source = 'feed' and updated_at = first_seen", [
        find.item_id,
      ]);
      if (!gone.rowCount) throw new CardError("You’ve changed that card since. Archive it instead.", 409);
    }
    await client.query(
      "update finds set answer = $2, answered_at = case when $2::text is null then null else now() end, item_id = $3 where id = $1",
      [id, answer, item],
    );
  });
}

export async function changeTopics(input: unknown) {
  const topics = (input as { topics?: unknown } | null)?.topics;
  if (!Array.isArray(topics) || topics.some((t) => typeof t !== "string")) throw new CardError("That change couldn’t be read.");
  const clean = [...new Set(topics.map((t: string) => t.replaceAll("\0", "").replace(/\s+/g, " ").trim().toLowerCase()))].filter(
    Boolean,
  );
  if (clean.length > 200 || clean.some((t) => t.length > 80)) throw new CardError("Up to 200 topics, 80 characters each.");
  await saveTopics(clean);
}

/** The button on the board. Not too often, so the sources aren't bothered. */
export async function checkNow() {
  const { rowCount } = await db().query("select 1 from feed_checks where at > now() - interval '10 minutes' limit 1");
  if (rowCount) throw new CardError("They were checked a moment ago. Try again in ten minutes.", 409);
  await checkFeeds();
}
