// Checks what the model is sent in "Talk it through" and how its answers are read. No model and no database.
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildMessages, readAnswer } from "../lib/talk-prompt.ts";

const idea = {
  title: "Plant Alibi",
  note: "See what killed a plant",
  place: "Build idea, Forming",
  more: [
    ["Scope", ""],
    ["How it went", "Fine"],
  ],
};
const offer = { title: "B", note: "b" };
const answer = (o) => JSON.stringify({ reply: "Sure.", new_name: "", new_note: "", ...o });

test("the model gets the idea, the others and what was said, in order", () => {
  const others = [idea, { title: "Soup\nWeather", note: "x".repeat(500) }];
  const said = [
    { mine: true, text: "Hi", offer: null },
    { mine: false, text: "Yes", offer },
  ];
  const sent = buildMessages(idea, others, said, "Next");
  assert.deepEqual(
    sent.map((m) => m.role),
    ["system", "system", "user", "assistant", "user"],
  );
  assert.ok(sent[0].content.endsWith(`- Soup Weather: ${"x".repeat(109)}…`));
  assert.ok(sent[1].content.includes("Name: Plant Alibi\n"));
  assert.ok(sent[1].content.includes("How it went: Fine"));
  assert.ok(!sent[1].content.includes("Scope"));
  assert.deepEqual(JSON.parse(sent[3].content), { reply: "Yes", new_name: "B", new_note: "b" });
  assert.equal(sent[4].content, "Next");
});

test("a long conversation sends only the latest part", () => {
  const said = Array.from({ length: 80 }, (_, k) => ({ mine: k % 2 === 0, text: `m${k}`, offer: null }));
  const sent = buildMessages(idea, [], said, "Next");
  assert.equal(sent.length, 33);
  assert.equal(sent[2].content, "m50");
});

test("answers are read, even from a model that doesn't keep to the format", () => {
  const full = answer({ new_name: "B", new_note: "b" });
  assert.deepEqual(readAnswer(answer(), idea), { text: "Sure.", offer: null });
  assert.deepEqual(readAnswer(`Here you go:\n${full}\nDone`, idea), { text: "Sure.", offer });
  assert.deepEqual(readAnswer("Just talking.", idea), { text: "Just talking.", offer: null });
  assert.equal(readAnswer(answer({ reply: "", new_name: "B", new_note: "b" }), idea).text, "Here is a new version.");
});

test("a version that is incomplete, too long or unchanged isn't offered", () => {
  const bad = [
    { new_name: "B" },
    { new_note: "b" },
    { new_name: "B".repeat(301), new_note: "b" },
    { new_name: idea.title, new_note: idea.note },
    { new_name: 5, new_note: "b" },
  ];
  for (const o of bad) assert.equal(readAnswer(answer(o), idea).offer, null);
});

test("an answer that can't be read is refused", () => {
  for (const raw of ['{"reply": "cut o', "{}", "", '{"reply": 5}']) assert.equal(readAnswer(raw, idea), null);
});
