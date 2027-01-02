import "server-only";
import { DECKS, stepOf } from "@/components/station/rooms";
import { FACTS, TALK_MODEL, TALK_STARTS } from "@/content/ideas";
import { CardError, refuseRepeats } from "@/lib/cards";
import { db, transaction } from "@/lib/db";
import { ModelError, modelReady } from "@/lib/openrouter";
import { answerTalk } from "@/lib/talk-answer";
import type { Remark, Version } from "@/lib/talk-prompt";

/** "Talk it through": a conversation about one card. Its text is in the database and goes to the model, nowhere else. */

const LONGEST = 4_000;

type Row = {
  id: number;
  mine: boolean;
  text: string;
  offer_title: string | null;
  offer_note: string | null;
  was_title: string | null;
  saved_as: number | null;
  cost: string | null;
};

const offerOf = (row: Row): Version | null =>
  row.offer_title === null ? null : { title: row.offer_title, note: row.offer_note! };

async function messages(item: number) {
  const { rows } = await db().query<Row>("select * from talk where item_id = $1 order by id", [item]);
  return rows;
}

export async function readTalk(item: number) {
  const rows = await messages(item);
  return {
    ready: modelReady(),
    model: TALK_MODEL.name,
    cost: rows.reduce((sum, row) => sum + Number(row.cost ?? 0), 0),
    messages: rows.map((row) => ({
      id: String(row.id),
      mine: row.mine,
      text: row.text,
      offer: offerOf(row),
      used: row.was_title !== null,
      savedAs: row.saved_as === null ? null : String(row.saved_as),
    })),
  };
}

/** The most remarks sent along, newest first. */
const REMARKS = 40;

/** What they said about every other card: in conversations, when trying it, when it was done, and when setting it aside. */
export async function remarksElsewhere(item: number) {
  const { rows } = await db().query<Remark>(
    `select card, note, text from (
       select i.title as card, i.note, t.text, t.at from talk t join items i on i.id = t.item_id
       where t.mine and t.item_id <> $1 and t.text <> all($2)
       union all
       select i.title, i.note, own.text, i.updated_at from items i, lateral (values (i.fix), (i.went), (i.reason)) own(text)
       where i.id <> $1 and own.text <> ''
     ) r order by at desc limit ${REMARKS}`,
    [item, TALK_STARTS],
  );
  return rows;
}

export async function say(item: number, input: unknown) {
  const raw = (input as { text?: unknown } | null)?.text;
  const text = typeof raw === "string" ? raw.replaceAll("\0", "").trim() : "";
  if (!text) throw new CardError("Write something first.");
  if (text.length > LONGEST) throw new CardError(`That’s too long. The limit is ${LONGEST} characters.`);

  const [card, remarks, said] = await Promise.all([
    db().query(
      `select title, note, part, source, line, step, status, sector, scores, scope, fix, went, coalesce(reason, '') as reason
       from items where id = $1`,
      [item],
    ),
    remarksElsewhere(item),
    messages(item),
  ]);
  const c = card.rows[0];
  if (!c) throw new CardError("That card is gone.", 404);
  const line = DECKS.findIndex((deck) => deck.key === c.line);
  const held = c.status === "archived" ? " (archived)" : c.status === "later" ? " (kept for later)" : "";

  let answer;
  try {
    answer = await answerTalk(
      TALK_MODEL.id,
      {
        title: c.title,
        note: c.note,
        place:
          c.source === "spark"
            ? "a spark, which is two things to read and a question, not an idea. What they say about it is the start of one. Help them find it and never offer a new wording of the question"
            : `${DECKS[line].one}, ${stepOf(line, c.step).name}${held}`,
        more: [
          ["First test, or the part worth borrowing", c.part],
          ["Subject", c.sector ?? ""],
          ["First-guess scores out of 5", c.scores ? FACTS.map((f, k) => `${f} ${c.scores[k]}`).join(", ") : ""],
          ["Scope", c.scope],
          ["What wasn’t right when they tried it", c.fix],
          ["How it went", c.went],
          ["Why they set it aside", c.reason],
        ],
      },
      remarks,
      said.map((row) => ({ mine: row.mine, text: row.text, offer: offerOf(row) })),
      text,
    );
  } catch (error) {
    if (error instanceof ModelError) throw new CardError(error.message, 502);
    throw error;
  }

  // Saved together, so a question that got no answer isn't left behind.
  await db().query(
    `insert into talk (item_id, mine, text, offer_title, offer_note, model, cost)
     values ($1, true, $2, null, null, null, null), ($1, false, $3, $4, $5, $6, $7)`,
    [item, text, answer.text, answer.offer?.title ?? null, answer.offer?.note ?? null, answer.model, answer.cost],
  );
  return readTalk(item);
}

/**
 * Saves an offered idea as its own card, and leaves the card it came from as it is.
 * An agent can start one too: it adds its offer to the conversation, then calls this with "agent".
 */
export async function startIdea(item: number, message: number, by: "remark" | "agent" = "remark") {
  await refuseRepeats(
    transaction(async (client) => {
      const { rows } = await client.query<Row>(
        "select * from talk where id = $1 and item_id = $2 and offer_title is not null for update",
        [message, item],
      );
      if (!rows[0]) throw new CardError("That idea is gone.", 404);
      if (rows[0].saved_as !== null) return;
      const offer = offerOf(rows[0])!;
      const made = await client.query<{ id: number }>(
        "insert into items (title, note, source) values ($1, $2, $3) returning id",
        [offer.title, offer.note, by],
      );
      await client.query("update talk set saved_as = $2 where id = $1", [message, made.rows[0].id]);
    }),
  );
  return readTalk(item);
}

/** Puts an offered version on the card, or brings back what was there before. */
export async function saveVersion(item: number, message: number, input: unknown) {
  const used = (input as { used?: unknown } | null)?.used;
  if (typeof used !== "boolean") throw new CardError("That change couldn’t be read.");
  await refuseRepeats(
    transaction(async (client) => {
      const { rows } = await client.query<Version>("select title, note from items where id = $1 for update", [item]);
      const now = rows[0];
      const found = await client.query<Row & { was_note: string | null }>(
        "select * from talk where id = $1 and item_id = $2 and offer_title is not null",
        [message, item],
      );
      const row = found.rows[0];
      if (!now || !row) throw new CardError("That version is gone.", 404);
      if (used === (row.was_title !== null)) return;
      const offer = offerOf(row)!;
      if (!used && (now.title !== offer.title || now.note !== offer.note))
        throw new CardError("You’ve changed this card since, so it stays as it is.", 409);
      const next = used ? offer : { title: row.was_title!, note: row.was_note! };
      await client.query("update items set title = $2, note = $3 where id = $1", [item, next.title, next.note]);
      await client.query("update talk set was_title = $2, was_note = $3 where id = $1", [
        message,
        used ? now.title : null,
        used ? now.note : null,
      ]);
    }),
  );
  return readTalk(item);
}
