// Has a real conversation about a few made-up ideas with each model named, and prints what came back.
//
//   npm run try:talk -- deepseek/deepseek-v4.1-flash z-ai/glm-5.3:free
//
// It needs OPENROUTER_API_KEY in .env, and has eight turns per model. It reads no real ideas.
// To try real remarks, name a file that is kept out of this repo:
//
//   npm run try:talk -- deepseek/deepseek-v4.1-flash --remarks /somewhere/remarks.json
//
// It holds [{ "card", "note", "text", "say": true }]. Each remark marked "say" is said about its own card,
// with all the others as what was said before.
import { readFileSync } from "node:fs";
import { answerTalk } from "../lib/talk-answer.ts";

const IDEAS = [
  ["Lamp Post Library", "Borrow a book from a box on your street and see where it went next"],
  ["Soup Weather", "A text at 4 pm when tomorrow is cold enough for soup, with one recipe"],
  ["Who Has a Ladder?", "Ask neighbors for a tool you need once, and give it back by Sunday"],
  ["No Boat Today", "How many days a year does wind stop the ferries in Maine?"],
  ["Plant Alibi", "Photograph a dying plant and hear what probably killed it"],
  ["Quiet Hours", "See when the swimming pool is emptiest, from the lifeguard's own count"],
  ["Spare Button", "Match a lost button to one that someone nearby is about to throw away"],
].map(([title, note]) => ({ title, note }));
const REMARKS = [
  { card: "Lamp Post Library", note: "Borrow a book from a box on your street", text: "I don't care about the books. Following an object through strangers' hands is the good part." },
  { card: "Who Has a Ladder?", note: "Ask neighbors for a tool you need once", text: "Nobody will do this without being pushed." },
];
const TALKS = [
  ["No Boat Today", ["What already exists?", "Are you able to provide links to them? What would be new?"]],
  ["Plant Alibi", ["Who would actually use this more than once?", "Ok, give me a version that fits that."]],
  ["Spare Button", ["What already exists? Give me links.", "So what would be new?"]],
  ["Quiet Hours", ["Does anything I said before help here?", "Yes, do that. Write the new version."]],
];

let total = 0;

async function turn(model, idea, remarks, said, text) {
  const began = Date.now();
  const answer = await answerTalk(model, idea, remarks, said, text);
  total += answer.cost;
  console.log(answer.text);
  if (answer.offer) console.log(`[NEW VERSION] ${answer.offer.title}: ${answer.offer.note}`);
  const seconds = ((Date.now() - began) / 1000).toFixed(1);
  console.log(`(${seconds}s, $${answer.cost.toFixed(6)}, looked up: ${answer.searches.join(" | ") || "nothing"})`);
  return answer;
}

const args = process.argv.slice(2);
const at = args.indexOf("--remarks");
const real = at < 0 ? null : JSON.parse(readFileSync(args.splice(at, 2)[1], "utf8"));
const talks = real
  ? real.filter((r) => r.say).map((r) => [{ title: r.card, note: r.note }, [r.text], real.filter((other) => other !== r)])
  : TALKS.map(([title, turns]) => [IDEAS.find((i) => i.title === title), turns, REMARKS]);

for (const model of args) {
  console.log(`\n######## ${model}`);
  for (const [card, turns, remarks] of talks) {
    const idea = { ...card, place: "Build idea, Forming", more: [] };
    const said = [];
    console.log(`\n=== ${card.title}`);
    for (const text of turns) {
      console.log(`\n> ${text}`);
      const reply = await turn(model, idea, remarks, said, text).catch((error) => console.log(`FAILED: ${error.message}`));
      if (!reply) break;
      said.push({ mine: true, text, offer: null }, { mine: false, ...reply });
    }
  }
}
console.log(`\nTotal: $${total.toFixed(6)}`);
