import "server-only";
import { db } from "@/lib/db";
import { modelReady, postToOpenRouter } from "@/lib/openrouter";
import { fitIn, requestFor, versionOf, type Readable } from "./question";

// Enough for the first day of every feed at once. Each find costs about $0.00004, so a run stays under ten cents.
const MOST = 1500;
const AT_ONCE = 12;
const SECONDS = 45;

/** Finds that are still waiting for an answer and haven't gone stale. Used with "finds" in the query. */
export const WAITING = `answer is null and rule is null
  and case when closes is null then first_seen > now() - interval '14 days' else closes >= current_date end`;

/**
 * Asks the decision model how well each waiting find fits, and saves the answers. It only ranks: nothing is hidden.
 * What it doesn't get to, or fails on, keeps its place by keyword and is tried again at the next check.
 */
export async function sortFinds(topics: string[]) {
  if (!modelReady()) return { sorted: 0, problem: null };
  const version = versionOf(topics);
  const { rows } = await db().query<Readable & { id: number }>(
    `select id, kind, title, summary, closes::text from finds left join find_fits on find_id = id
     where ${WAITING} and version is distinct from $1 order by score desc, id desc limit $2`,
    [version, MOST],
  );
  const fits: { id: number; fit: number }[] = [],
    stopAt = Date.now() + SECONDS * 1000;
  let next = 0,
    failures = 0,
    problem: string | null = null;
  const work = async () => {
    // A few failures in a run are bad luck. More means the key, the credit or the model is the trouble.
    while (next < rows.length && failures < 5 && Date.now() < stopAt) {
      const find = rows[next++];
      try {
        // Only to hosts that don't store or train on what they are sent.
        const body = { ...requestFor(find, topics), provider: { data_collection: "deny" } };
        fits.push({ id: find.id, fit: fitIn(await postToOpenRouter("decisions", body, 10)) });
      } catch (error) {
        failures++;
        problem = (error as Error).message;
      }
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
  await db().query(
    `insert into find_fits (find_id, fit, version)
     select id, fit, $2 from jsonb_to_recordset($1::jsonb) as x(id int, fit real) where exists (select 1 from finds where finds.id = x.id)
     on conflict (find_id) do update set fit = excluded.fit, version = excluded.version, at = now()`,
    [JSON.stringify(fits), version],
  );
  if (problem) console.error(`Sorting: ${failures} failed. ${problem}`);
  return { sorted: fits.length, problem };
}
