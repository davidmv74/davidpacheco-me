import { createHash } from "node:crypto";

/**
 * What the decision model is asked about each find. It reads, and answers with a probability. It writes nothing.
 * No network and no database here. Tested in tests/feeds.test.mjs.
 */

/** Any model that takes OpenRouter's Decisions API works here. Compared on real finds before this one was picked. */
export const MODEL = "typesafe/jev-1.16";

export type Readable = { kind: string; title: string; summary: string; closes: string | null };

// This repo is public, so the topics come from the database and never stand here.
export function questionFor(topics: string[]) {
  return {
    fit: {
      type: "noul",
      instructions:
        "The reader works alone, builds small software tools for everyday people, and writes nonfiction essays. " +
        `Their topics: ${topics.join(", ") || "none given"}. Is this item worth putting in front of the reader?`,
      criteria: {
        true: "It gives the reader usable evidence, a finding or a new development for a tool or an essay on one of the topics, or it shows a specific problem on one of the topics that many people have in daily life or work, or it is a call for nonfiction writing the reader could enter.",
        false:
          "It is off the topics, is only useful to specialist researchers or engineers, is a call the reader could not enter, such as one for students, poetry or fiction, or is general chatter, a request for recommendations, or anger at one company.",
      },
    },
  };
}

/** Changes with the model, the wording or the topics, so finds sorted under an older one are sorted again. */
export const versionOf = (topics: string[]) =>
  `${MODEL} ${createHash("sha256").update(JSON.stringify(questionFor(topics))).digest("hex").slice(0, 12)}`;

export const requestFor = (find: Readable, topics: string[]) => ({
  model: MODEL,
  state: { kind: find.kind, title: find.title, summary: find.summary || "(none given)", closes: find.closes ?? "(no date)" },
  questions: questionFor(topics),
});

/** The probability in an answer. Throws on anything else, so that a bad answer is never saved as a low one. */
export function fitIn(answer: unknown): number {
  const fit = (answer as { answers?: { fit?: { noul?: unknown } } } | null)?.answers?.fit?.noul;
  if (typeof fit !== "number" || !(fit >= 0 && fit <= 1)) throw new Error("gave no probability");
  return fit;
}
