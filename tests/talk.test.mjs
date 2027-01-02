// Checks what the model is sent in "Talk it through" and how its answers are read. No model and no database.
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildMessages, checkLinks, readAnswer, searchesIn, withResults } from "../lib/talk-prompt.ts";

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

test("the model gets the idea, the remarks on other cards and what was said, in order", () => {
  const remarks = [
    { card: "Soup\nWeather", note: "Hot\nsoup", text: "x".repeat(900) },
    { card: "No Note", note: "", text: "Too\ncute" },
  ];
  const said = [
    { mine: true, text: "Hi", offer: null },
    { mine: false, text: "Yes", offer },
  ];
  const sent = buildMessages(idea, remarks, said, "Next");
  assert.deepEqual(
    sent.map((m) => m.role),
    ["system", "system", "user", "assistant", "user"],
  );
  assert.ok(sent[0].content.endsWith(`- About "Soup Weather" (Hot soup): ${"x".repeat(699)}…\n- About "No Note": Too cute`));
  assert.ok(sent[1].content.includes("Name: Plant Alibi\n"));
  assert.ok(sent[1].content.includes("How it went: Fine"));
  assert.ok(!sent[1].content.includes("Scope"));
  assert.equal(sent[3].content, "Yes\n\nNEW VERSION\nName: B\nNote: b");
  // What an answer with a version looks like in the conversation is also how the next one is read.
  assert.deepEqual(readAnswer(sent[3].content, idea), { text: "Yes", offer });
  assert.equal(sent[4].content, "Next");
});

test("a long conversation sends only the latest part", () => {
  const said = Array.from({ length: 80 }, (_, k) => ({ mine: k % 2 === 0, text: `m${k}`, offer: null }));
  const sent = buildMessages(idea, [], said, "Next");
  assert.equal(sent.length, 33);
  assert.equal(sent[2].content, "m50");
});

test("an answer is split into what is said and the version it offers", () => {
  const long = 'Search for "ISO New England" first. {It\'s fine.}';
  assert.deepEqual(readAnswer(long, idea), { text: long, offer: null });
  assert.deepEqual(readAnswer("Sure.\n\n**NEW VERSION**\n**Name:** B\n**Note:** b", idea), { text: "Sure.", offer });
  assert.deepEqual(readAnswer("NEW VERSION\nName: B\nNote: b", idea), { text: "Here is a new version.", offer });
  assert.equal(readAnswer("  ", idea), null);
});

test("a version that is incomplete, too long or unchanged isn't offered", () => {
  for (const [name, note] of [["B".repeat(301), "b"], [idea.title, idea.note], ["", "b"]])
    assert.equal(readAnswer(`Sure.\n\nNEW VERSION\nName: ${name}\nNote: ${note}`, idea)?.offer ?? null, null);
});

test("only addresses that a search found reach the page", () => {
  const known = ["https://www.gridstatus.io/live", "https://en.wikipedia.org/wiki/Grid_(power)"];
  assert.equal(
    checkLinks("[Grid](https://gridstatus.io/live/), [Fake](https://made.up/x), https://made.up/y and https://www.gridstatus.io/live.", known),
    "[Grid](https://www.gridstatus.io/live), Fake, (no link) and [gridstatus.io/live](https://www.gridstatus.io/live)",
  );
  assert.equal(checkLinks("[W](https://en.wikipedia.org/wiki/Grid_(power))", known), "[W](https://en.wikipedia.org/wiki/Grid_%28power%29)");
});

test("what the model asks to look up is checked", () => {
  const call = (input) => [{ name: "look_up", input }];
  assert.deepEqual(searchesIn(call('{"searches": ["a b", "a b", 5, "c", "d", "e"]}')), ["a b", "c", "d"]);
  for (const bad of ["", "{}", '{"searches": "a"}']) assert.deepEqual(searchesIn(call(bad)), []);
  const sent = withResults([{ role: "user", content: "Hi" }], [{ where: "GitHub", title: "T", url: "https://x.y", about: "Z" }]);
  assert.ok(sent[0].content.startsWith("Hi\n\n(Search results") && sent[0].content.endsWith("- GitHub: T. Z https://x.y"));
});
