// Has a real conversation about three made-up ideas with each model named, and prints what came back.
//
//   npm run try:talk -- deepseek/deepseek-v4.1-flash z-ai/glm-5.3:free
//
// It needs OPENROUTER_API_KEY in .env, and makes six requests per model. It reads no real ideas.
import { askModel } from "../lib/openrouter.ts";
import { ANSWER, buildMessages, readAnswer } from "../lib/talk-prompt.ts";

const OTHERS = [
  ["Lamp Post Library", "Borrow a book from a box on your street and see where it went next"],
  ["Soup Weather", "A text at 4 pm when tomorrow is cold enough for soup, with one recipe"],
  ["Who Has a Ladder?", "Ask neighbors for a tool you need once, and give it back by Sunday"],
  ["Plant Alibi", "Photograph a dying plant and hear what probably killed it"],
  ["Quiet Hours", "See when the swimming pool is emptiest, from the lifeguard's own count"],
  ["Spare Button", "Match a lost button to one that someone nearby is about to throw away"],
].map(([title, note]) => ({ title, note }));
const TALKS = [
  ["Plant Alibi", ["Who would actually use this more than once?", "Ok, give me a version that fits that."]],
  ["Spare Button", ["Make it smaller. I have one evening.", "Does something like this already exist?"]],
  ["Quiet Hours", ["Could I borrow part of another idea of mine to make this better?", "Yes, do that. Write the new version."]],
];

let total = 0;

async function turn(model, idea, said, text) {
  const began = Date.now();
  const messages = buildMessages(idea, OTHERS, said, text);
  const answer = await askModel({ model, effort: "low", maxTokens: 4000, schema: ANSWER, messages });
  const reply = readAnswer(answer.text, idea);
  total += answer.cost;
  const seconds = ((Date.now() - began) / 1000).toFixed(1);
  console.log(reply ? reply.text : "UNREADABLE: " + answer.text);
  if (reply?.offer) console.log(`[NEW VERSION] ${reply.offer.title}: ${reply.offer.note}`);
  console.log(`(${seconds}s, $${answer.cost.toFixed(6)}, ${answer.text.startsWith("{") ? "JSON" : "not JSON"})`);
  return reply;
}

for (const model of process.argv.slice(2)) {
  console.log(`\n######## ${model}`);
  for (const [title, turns] of TALKS) {
    const idea = { ...OTHERS.find((o) => o.title === title), place: "Build idea, Evening test", more: [] };
    const said = [];
    console.log(`\n=== ${title}`);
    for (const text of turns) {
      console.log(`\n> ${text}`);
      const reply = await turn(model, idea, said, text).catch((error) => console.log(`FAILED: ${error.message}`));
      if (!reply) break;
      said.push({ mine: true, text, offer: null }, { mine: false, ...reply });
    }
  }
}
console.log(`\nTotal: $${total.toFixed(6)}`);
