import "server-only";
import { DECKS, stepOf } from "@/components/station/rooms";
import { FACTS, TALK_MODEL } from "@/content/ideas";
import { CardError, refuseRepeats } from "@/lib/cards";
import { db, transaction } from "@/lib/db";
import { askModel, ModelError, modelReady } from "@/lib/openrouter";
import { ANSWER, buildMessages, readAnswer, type Version } from "@/lib/talk-prompt";

/** "Talk it through": a conversation about one card. Its text is in the database and goes to the model, nowhere else. */

const LONGEST = 4_000;

type Row = {
  id: number;
  mine: boolean;
  text: string;
  offer_title: string | null;
  offer_note: string | null;
  was_title: string | null;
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
    })),
  };
}

export async function say(item: number, input: unknown) {
  const raw = (input as { text?: unknown } | null)?.text;
  const text = typeof raw === "string" ? raw.replaceAll("\0", "").trim() : "";
  if (!text) throw new CardError("Write something first.");
  if (text.length > LONGEST) throw new CardError(`That’s too long. The limit is ${LONGEST} characters.`);

  const [card, others, said] = await Promise.all([
    db().query(
      `select title, note, part, line, step, status, sector, scores, scope, fix, went, coalesce(reason, '') as reason
       from items where id = $1`,
      [item],
    ),
    // Every idea, archived ones too, since a part of one may be worth borrowing. Always in the same order.
    db().query<Version>("select title, note from items where line = 'ideas' or scores is not null order by id limit 400"),
    messages(item),
  ]);
  const c = card.rows[0];
  if (!c) throw new CardError("That card is gone.", 404);
  const line = DECKS.findIndex((deck) => deck.key === c.line);
  const held = c.status === "archived" ? " (archived)" : c.status === "later" ? " (kept for later)" : "";

  let answer, reply;
  try {
    answer = await askModel({
      model: TALK_MODEL.id,
      effort: "low",
      maxTokens: 4_000,
      schema: ANSWER,
      messages: buildMessages(
        {
          title: c.title,
          note: c.note,
          place: `${DECKS[line].one}, ${stepOf(line, c.step).name}${held}`,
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
        others.rows,
        said.map((row) => ({ mine: row.mine, text: row.text, offer: offerOf(row) })),
        text,
      ),
    });
    reply = readAnswer(answer.text, c);
    if (!reply) throw new ModelError("The model’s answer couldn’t be read. Try again.");
  } catch (error) {
    if (error instanceof ModelError) throw new CardError(error.message, 502);
    throw error;
  }

  // Saved together, so a question that got no answer isn't left behind.
  await db().query(
    `insert into talk (item_id, mine, text, offer_title, offer_note, model, cost)
     values ($1, true, $2, null, null, null, null), ($1, false, $3, $4, $5, $6, $7)`,
    [item, text, reply.text, reply.offer?.title ?? null, reply.offer?.note ?? null, answer.model, answer.cost],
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
