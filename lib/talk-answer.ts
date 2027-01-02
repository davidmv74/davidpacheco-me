import { lookUp } from "./lookup.ts";
import { askModel, ModelError } from "./openrouter.ts";
import { buildMessages, checkLinks, linksIn, LOOK_UP, readAnswer, searchesIn, withResults, type Idea, type Remark, type Said } from "./talk-prompt.ts";

/** One turn of "Talk it through", from what was said to what comes back. No database, so it can be tried on its own. */
export async function answerTalk(model: string, idea: Idea, remarks: Remark[], said: Said[], text: string) {
  const messages = buildMessages(idea, remarks, said, text);
  const ask = { model, maxTokens: 8_000, effort: "high" as const };

  let answer = await askModel({ ...ask, effort: "low", messages, tools: [LOOK_UP] });
  let cost = answer.cost;
  // Free indexes first, by code. Only then the model, with at most one paid web search for what they miss.
  const searches = searchesIn(answer.calls);
  const known = [idea.note, text, ...said.map((m) => m.text)].flatMap(linksIn);
  if (searches.length) {
    const results = await lookUp(searches);
    answer = await askModel({ ...ask, messages: withResults(messages, results), tools: [WEB_SEARCH] });
    cost += answer.cost;
    known.push(...results.map((r) => r.url), ...answer.links);
  }
  const reply = readAnswer(answer.text, idea);
  if (!reply) throw new ModelError("The model’s answer couldn’t be read. Try again.");
  return { text: checkLinks(reply.text, known), offer: reply.offer, model: answer.model, cost, searches };
}

/** A tenth of a cent for each search. */
const WEB_SEARCH = {
  type: "openrouter:web_search",
  parameters: { engine: "parallel", mode: "turbo", max_results: 8, max_uses: 1, max_characters: 700 },
};
