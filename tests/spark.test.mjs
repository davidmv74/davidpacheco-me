// Checks what the model is sent to make a spark and which answers are turned down. No model and no database.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readSpark, sparkMessages, sparkNote } from "../lib/spark-prompt.ts";

const near = [{ id: 1, source: "Lamp News", title: "Robots get 2 legs", summary: "They fell 40% less.", url: "https://a.example/1" }];
const far = [{ id: 2, source: "Goat Daily", title: "Goats vote", summary: "A herd moves when enough stand up.", url: "https://b.example/2" }];
const question = "Who in your street decides when it is time to go?";
const answer = (change = {}) =>
  JSON.stringify({ near: { id: 1, about: "They fell 40% less." }, far: { id: 2, about: "Goats stand up to vote." }, question, ...change });

test("the model gets both lists, the remarks and the questions already asked", () => {
  const sent = sparkMessages(near, far, [{ card: "Soup", note: "", text: "Too\ncute" }], ["Who rings the bell?"]);
  assert.deepEqual(sent.map((m) => m.role), ["system", "user"]);
  for (const part of ["NEAR:\n1. Robots get 2 legs (Lamp News)", "FAR:\n2. Goats vote", '- About "Soup": Too cute', "- Who rings the bell?"])
    assert.ok(sent[1].content.includes(part), part);
});

test("a good answer becomes a spark, with the title and link from the find itself", () => {
  const spark = readSpark("```json\n" + answer() + "\n```", near, far);
  assert.equal(spark.question, question);
  assert.deepEqual(spark.far, { title: "Goats vote", url: "https://b.example/2", source: "Goat Daily", about: "Goats stand up to vote." });
  assert.ok(sparkNote(spark).includes("https://a.example/1"));
});

test("an answer that made something up is turned down", () => {
  for (const change of [
    { near: { id: 2, about: "From the wrong list." } },
    { near: { id: 9, about: "From no list." } },
    { near: { id: 1, about: "They fell 90% less." } },
    { far: { id: 2 } },
    { question: "Goats are good" },
    { question: "" },
  ])
    assert.throws(() => readSpark(answer(change), near, far), JSON.stringify(change));
  assert.throws(() => readSpark("Sorry, no.", near, far));
});
