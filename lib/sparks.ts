import "server-only";
import { SOURCES } from "@/content/feeds";
import { TALK_MODEL } from "@/content/ideas";
import { db, transaction } from "@/lib/db";
import { checkFeeds } from "@/lib/feeds/run";
import { modelReady } from "@/lib/openrouter";
import { askForSpark } from "@/lib/spark-answer";
import { sparkNote, type Read } from "@/lib/spark-prompt";
import { remarksElsewhere } from "@/lib/talk";

/** Sparks: one a day, made from the finds without being asked. Code picks what to choose from, and the model picks the pair. */

const nameOf = (id: string) => SOURCES.find((s) => s.id === id)?.name ?? id;

/** News is written for anyone, so the distant read always comes from it. */
const FOR_ANYONE = SOURCES.filter((s) => s.kind === "news").map((s) => s.id);

/** A few from each source, in a different order each time, from finds no spark has used yet. */
async function choose(where: string, each: number, most: number): Promise<Read[]> {
  const { rows } = await db().query<Read>(
    `select id, source, title, summary, url from (
       select f.*, row_number() over (partition by source order by random()) as place from finds f join find_fits on find_id = id
       where rule is null and answer is distinct from 'no' and summary <> '' and first_seen > now() - interval '30 days'
         and not exists (select 1 from sparks where f.url in (near->>'url', far->>'url')) and ${where}
     ) x where place <= $1 order by random() limit $2`,
    [each, most],
  );
  return rows.map((r) => ({ ...r, source: nameOf(r.source) }));
}

/** Makes today's spark, unless there is one. Nothing to choose from, or no key, means no spark today. */
export async function makeSpark() {
  if (!modelReady() || (await sparkToday())) return;
  const news = `source in (${FOR_ANYONE.map((id) => `'${id}'`).join(", ")})`;
  const [near, far, remarks, asked] = await Promise.all([
    choose("fit >= 0.75 and kind in ('news', 'paper', 'post')", 4, 16),
    choose(`fit < 0.5 and matched = '{}' and ${news}`, 7, 18),
    remarksElsewhere(0),
    db().query<{ title: string }>("select title from sparks join items on id = item_id order by day desc limit 14"),
  ]);
  if (near.length < 3 || far.length < 3) return;
  const spark = await askForSpark(TALK_MODEL.id, near, far, remarks.slice(0, 15), asked.rows.map((r) => r.title));
  try {
    await transaction(async (client) => {
      const made = await client.query<{ id: number }>(
        "insert into items (title, note, source, status) values ($1, $2, 'spark', 'archived') returning id",
        [spark.question, sparkNote(spark)],
      );
      await client.query("insert into sparks (item_id, near, far, model, cost) values ($1, $2, $3, $4, $5)", [
        made.rows[0].id,
        spark.near,
        spark.far,
        spark.model,
        spark.cost,
      ]);
    });
  } catch (error) {
    // Another device made today's while this one was thinking, or the question has been asked before.
    if ((error as { code?: string }).code !== "23505") throw error;
  }
}

const sparkToday = async () => Boolean((await db().query("select 1 from sparks where day = current_date")).rowCount);

/** Whether the board should ask for today's round: no spark yet, and the means to make one. */
export const roundDue = async () => modelReady() && !(await sparkToday());

/**
 * What happens every day without being asked. The live site's schedule does it in the morning.
 * Opening the board does it too, so a day the schedule missed, or a preview that has none, still gets its spark.
 */
export async function dailyRound() {
  const { rowCount } = await db().query("select 1 from feed_checks where at > now() - interval '26 hours' limit 1");
  if (!rowCount) await checkFeeds();
  await makeSpark();
}
