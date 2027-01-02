import "server-only";
import type { PoolClient } from "pg";
import { DECKS } from "@/components/station/rooms";
import { db, transaction } from "@/lib/db";
import type { Side } from "@/lib/spark-prompt";

/**
 * The cards on the private board: how they look to the page, and how they are
 * stored. Everything a browser sends is checked here before it is saved.
 */

/** A card as the page knows it. "line" and "step" are places in DECKS. */
export type Card = {
  title: string;
  note: string;
  link: string;
  line: number;
  step: number;
  /** "" on the board, "later" kept for later, "no" archived. */
  hold: "" | "later" | "no";
  due: string;
  scope: string;
  fix: string;
  went: string;
  why: string;
  /** Scores for a video story, each "0" to "5", or "" until given. */
  s0: string;
  s1: string;
  s2: string;
  s3: string;
  s4: string;
};

/** Something the person can fix. Its message is shown on the board. */
export class CardError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 404 | 409 | 502 = 400,
  ) {
    super(message);
  }
}

const MARKS = ["s0", "s1", "s2", "s3", "s4"] as const;
const LIMITS = { title: 300, note: 10_000, link: 2_000, scope: 10_000, fix: 10_000, went: 10_000, why: 2_000 } as const;
const EMPTY: Card = {
  title: "",
  note: "",
  link: "",
  line: 0,
  step: 0,
  hold: "",
  due: "",
  scope: "",
  fix: "",
  went: "",
  why: "",
  s0: "",
  s1: "",
  s2: "",
  s3: "",
  s4: "",
};

const inRoom = (line: number, step: number) => DECKS[line]?.rooms.some((room) => room.step === step);
const atEnd = (line: number, step: number) => DECKS[line]?.ends.some((end) => end.step === step);

function realDay(value: string) {
  const day = new Date(`${value}T00:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(+day) && day.toISOString().startsWith(value);
}

function merge(card: Card, input: unknown): Card {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new CardError("That change couldn’t be read.");
  const next: Record<string, unknown> = { ...card };
  for (const [key, value] of Object.entries(input)) {
    if (!Object.hasOwn(EMPTY, key) || typeof value !== typeof EMPTY[key as keyof Card]) {
      throw new CardError("That change couldn’t be read.");
    }
    // Postgres can't store a null character.
    next[key] = typeof value === "string" ? value.replaceAll("\0", "").trim() : value;
  }
  const out = next as Card;
  if (!out.title) throw new CardError("A card needs a name.");
  for (const [key, limit] of Object.entries(LIMITS)) {
    if (out[key as keyof typeof LIMITS].length > limit)
      throw new CardError(`That’s too long. The limit is ${limit} characters.`);
  }
  if (out.link && !/^https?:\/\/\S+$/.test(out.link)) throw new CardError("A link needs to start with https://.");
  if (out.due && !realDay(out.due)) throw new CardError("That isn’t a date.");
  if (!["", "later", "no"].includes(out.hold)) throw new CardError("That change couldn’t be read.");
  if (!inRoom(out.line, out.step) && !atEnd(out.line, out.step)) throw new CardError("That room doesn’t exist.");
  if (MARKS.some((mark) => !/^[0-5]?$/.test(out[mark]))) throw new CardError("Scores go from 0 to 5.");
  return out;
}

function statusOf(card: Card) {
  if (card.hold === "no") return "archived";
  if (card.hold === "later") return "later";
  if (atEnd(card.line, card.step)) return "done";
  // Build ideas stay hidden until they reach the evening test.
  return card.line === 0 && card.step < 2 ? "forming" : "active";
}

const COLUMNS = `id, title, note, part, source, coalesce(url, '') as url, sector, scores, line, step, status,
  coalesce(reason, '') as reason, sparked_by, scope, fix, went, marks, coalesce(due::text, '') as due, updated_at`;

type Row = {
  id: number;
  title: string;
  note: string;
  part: string;
  source: string;
  url: string;
  sector: string | null;
  scores: number[] | null;
  line: string;
  step: number;
  status: string;
  reason: string;
  sparked_by: string;
  scope: string;
  fix: string;
  went: string;
  marks: (number | null)[];
  due: string;
  updated_at: Date;
};

function fromRow(row: Row): Card {
  const mark = (k: number) => (row.marks[k] == null ? "" : String(row.marks[k]));
  return {
    title: row.title,
    note: row.note,
    link: row.url,
    line: DECKS.findIndex((deck) => deck.key === row.line),
    step: row.step,
    hold: row.status === "archived" ? "no" : row.status === "later" ? "later" : "",
    due: row.due,
    scope: row.scope,
    fix: row.fix,
    went: row.went,
    why: row.reason,
    s0: mark(0),
    s1: mark(1),
    s2: mark(2),
    s3: mark(3),
    s4: mark(4),
  };
}

/** In the same order as SAVED. */
const values = (card: Card) => [
  card.title,
  card.note,
  card.link || null,
  DECKS[card.line].key,
  card.step,
  statusOf(card),
  card.why || null,
  card.due || null,
  card.scope,
  card.fix,
  card.went,
  MARKS.map((mark) => (card[mark] === "" ? null : Number(card[mark]))),
];
const SAVED = "title, note, url, line, step, status, reason, due, scope, fix, went, marks";

/** The database refuses a second card with the same words on a line, or the same link. */
export async function refuseRepeats<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (error) {
    if ((error as { code?: string }).code === "23505") {
      const link = (error as { constraint?: string }).constraint === "items_url_key";
      throw new CardError(
        link ? "Another card already has that link." : "That line already has a card with this name.",
        409,
      );
    }
    throw error;
  }
}

export async function listCards() {
  const [{ rows }, grown, sparks] = await Promise.all([
    db().query<Row>(`select ${COLUMNS} from items order by id`),
    // The ideas that grew from something said about another card, with the words they grew from.
    db().query<{ id: number; from: number; words: string | null }>(
      `select saved_as as id, item_id as "from",
         (select text from talk said where said.item_id = offer.item_id and said.mine and said.id < offer.id order by said.id desc limit 1) as words
       from talk offer where saved_as is not null`,
    ),
    db().query<{ id: number; day: string; near: Side; far: Side; said: boolean }>(
      `select item_id as id, day::text, near, far,
         exists (select 1 from talk where talk.item_id = sparks.item_id and mine) as said from sparks`,
    ),
  ]);
  const grew = new Map(grown.rows.map((g) => [g.id, { from: String(g.from), words: g.words ?? "" }]));
  const spark = new Map(sparks.rows.map(({ id, ...s }) => [id, s]));
  return rows.map((row) => ({
    ...fromRow(row),
    id: String(row.id),
    at: row.updated_at.getTime(),
    grew: grew.get(row.id) ?? null,
    // Two reads and a question. The page shows it in the Inbox and never counts it as an idea.
    spark: spark.get(row.id) ?? null,
    // Only the ideas that were scored before the board existed carry a number.
    ...(row.scores && { n: row.id, scores: row.scores, part: row.part, src: row.sparked_by, sector: row.sector }),
  }));
}

export async function addCard(input: unknown) {
  const card = merge(EMPTY, input);
  const { rows } = await refuseRepeats(
    db().query<{ id: number }>(
      `insert into items (${SAVED}) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) returning id`,
      values(card),
    ),
  );
  return String(rows[0].id);
}

async function lock(client: PoolClient, id: number) {
  const { rows } = await client.query<Row>(`select ${COLUMNS} from items where id = $1 for update`, [id]);
  if (!rows[0]) throw new CardError("That card is gone.", 404);
  return fromRow(rows[0]);
}

export async function changeCard(id: number, input: unknown) {
  await refuseRepeats(
    transaction(async (client) => {
      const card = merge(await lock(client, id), input);
      await client.query(
        `update items set (${SAVED}) = ($2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) where id = $1`,
        [id, ...values(card)],
      );
    }),
  );
}

/** Only for undoing a card that was just added. Anything else is archived instead. */
export async function removeCard(id: number) {
  const { rowCount } = await db().query(
    "delete from items where id = $1 and source = 'board' and first_seen > now() - interval '1 hour'",
    [id],
  );
  if (!rowCount) throw new CardError("Only a card you just added can be undone. Archive it instead.", 409);
}
