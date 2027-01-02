import "server-only";
import { SOURCES, type Source } from "@/content/feeds";
import { db, transaction } from "@/lib/db";
import { linkKey, readSource, ruleAgainst, scoreFind, type Find } from "./read";
import { sortFinds } from "./sort";

const MAX_BYTES = 12_000_000;

async function fetchText(url: string) {
  const r = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; daily-feed-reader/1.0)",
      Accept: "application/rss+xml, application/atom+xml, application/xml, application/json;q=0.9, */*;q=0.5",
    },
    signal: AbortSignal.timeout(45_000),
    cache: "no-store",
  });
  if (!r.ok) throw new Error(`answered ${r.status}`);
  const body = await r.text();
  if (body.length > MAX_BYTES) throw new Error("sent far more than expected");
  return body;
}

async function check(source: Source, today: string, have: Set<string>, topics: string[]) {
  const all = new Map<string, Find>();
  for (const url of [source.url, ...(source.more ?? [])])
    for (const find of readSource(source, await fetchText(url), today)) all.set(find.key, find);
  const finds = [...all.values()];
  // A feed that suddenly holds nothing has most likely changed.
  if (!finds.length) throw new Error("had nothing in it");
  const rows = finds.map((f) => ({
    ...f,
    ...scoreFind(f, topics),
    source: source.id,
    kind: source.kind,
    rule: ruleAgainst(f, source.kind, today, have),
  }));
  // Seen before: note that it is still there, and take a moved deadline, but never ask about it again.
  const { rows: saved } = await db().query<{ fresh: boolean; rule: string | null }>(
    `insert into finds (key, source, kind, title, summary, url, published, closes, rule, score, matched)
     select key, source, kind, title, summary, url, published, closes, rule, score, matched
     from jsonb_to_recordset($1::jsonb) as x(key text, source text, kind text, title text, summary text, url text,
       published date, closes date, rule text, score real, matched text[])
     on conflict (key) do update set last_seen = now(), closes = excluded.closes
     returning xmax = 0 as fresh, rule`,
    [JSON.stringify(rows)],
  );
  const fresh = saved.filter((r) => r.fresh);
  return { found: finds.length, new: fresh.length, left_out: fresh.filter((r) => r.rule).length };
}

export type Check = { source: string; found: number; new: number; left_out: number; problem: string | null };

/** Checks every source once. One that fails doesn't stop the others. Running it twice changes nothing. */
export async function checkFeeds(): Promise<Check[]> {
  const today = new Date().toISOString().slice(0, 10);
  const [topics, cards] = await Promise.all([
    readTopics(),
    db().query<{ url: string }>("select url from items where url is not null"),
  ]);
  const have = new Set(cards.rows.flatMap((r) => linkKey(r.url) ?? []));
  const checks = await Promise.all(
    SOURCES.map(async (source): Promise<Check> => {
      let result = { found: 0, new: 0, left_out: 0 },
        problem: string | null = null;
      try {
        result = await check(source, today, have, topics);
      } catch (error) {
        // A database error's text can quote what it was saving, so only its code is kept.
        const { code, name, message } = error as Error & { code?: unknown };
        problem = typeof code === "string" ? `failed with ${code}` : name === "TimeoutError" ? "took too long" : message.slice(0, 200);
        console.error(`Feed ${source.id}: ${problem}`);
      }
      await db().query(
        "insert into feed_checks (source, found, new, left_out, problem) values ($1, $2, $3, $4, $5)",
        [source.id, result.found, result.new, result.left_out, problem],
      );
      return { source: source.id, ...result, problem };
    }),
  );
  // A source that was taken off the list takes its unanswered finds with it.
  await db().query("delete from finds where answer is null and source <> all($1)", [SOURCES.map((s) => s.id)]);
  // Long gone from its feed and never kept, so it can't come back as new.
  await db().query("delete from finds where last_seen < now() - interval '120 days' and answer is distinct from 'kept'");
  await db().query("delete from feed_checks where at < now() - interval '120 days'");
  // The finds are already saved, so the day's check counts even if the model can't be reached.
  await sortFinds(topics).catch((error) => console.error("Sorting failed:", error.code ?? error.name));
  return checks;
}

export async function readTopics() {
  const { rows } = await db().query<{ phrase: string }>("select phrase from topics order by phrase");
  return rows.map((r) => r.phrase);
}

/** Saves what to look for, and ranks everything still waiting again. */
export async function saveTopics(topics: string[]) {
  await transaction(async (client) => {
    await client.query("lock table topics in exclusive mode");
    await client.query("delete from topics");
    await client.query("insert into topics (phrase) select unnest($1::text[])", [topics]);
    const { rows } = await client.query<{ id: number; title: string; summary: string }>(
      "select id, title, summary from finds where answer is null and rule is null",
    );
    await client.query(
      `update finds set score = x.score, matched = x.matched
       from jsonb_to_recordset($1::jsonb) as x(id int, score real, matched text[]) where finds.id = x.id`,
      [JSON.stringify(rows.map((r) => ({ id: r.id, ...scoreFind(r, topics) })))],
    );
  });
}
