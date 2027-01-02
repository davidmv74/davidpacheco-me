import { askModel, ModelError } from "./openrouter.ts";
import { readSpark, sparkMessages, type Read } from "./spark-prompt.ts";
import type { Remark } from "./talk-prompt.ts";

/** One spark, from the two lists to what gets saved. No database, so it can be tried on its own. */
export async function askForSpark(model: string, near: Read[], far: Read[], remarks: Remark[], asked: string[]) {
  const messages = sparkMessages(near, far, remarks, asked);
  let cost = 0;
  for (let tries = 1; ; tries++) {
    const answer = await askModel({ model, messages, maxTokens: 12_000, effort: "high", seconds: 75 });
    cost += answer.cost;
    try {
      return { ...readSpark(answer.text, near, far), model: answer.model, cost };
    } catch (error) {
      // One more try, since the same question rarely goes wrong twice.
      if (tries === 2) throw new ModelError((error as Error).message);
    }
  }
}
