// Checks the OpenRouter balance and makes one small real chat request.
//   node --env-file-if-exists=.env scripts/openrouter-check.mjs balance
//   node --env-file-if-exists=.env scripts/openrouter-check.mjs chat [model]
import { OpenRouter } from "@openrouter/sdk";

const apiKey = process.env.OPENROUTER_API_KEY;
if (!apiKey) {
  console.error("OPENROUTER_API_KEY is not set.");
  process.exit(1);
}

async function balance() {
  const get = (path) =>
    fetch(`https://openrouter.ai/api/v1/${path}`, { headers: { Authorization: `Bearer ${apiKey}` } });
  const credits = await get("credits");
  if (credits.ok) {
    const { data } = await credits.json();
    console.log(`Balance: $${(data.total_credits - data.total_usage).toFixed(4)}`);
    return;
  }
  const key = await get("key");
  const body = await key.json();
  if (!key.ok) throw new Error(`HTTP ${key.status}: ${body.error?.message}`);
  console.log(`This key's remaining spend limit: $${body.data.limit_remaining}`);
}

async function chat(model = "openrouter/auto") {
  // No retries: a failed paid call should be read, not repeated.
  const client = new OpenRouter({ apiKey, retryConfig: { strategy: "none" } });
  const result = await client.chat.send({
    chatRequest: {
      model,
      messages: [{ role: "user", content: "In one line, say hello to the Idea Factory." }],
      maxTokens: 300,
      stream: false,
    },
  });
  console.log(JSON.stringify(
    { model: result.model, reply: result.choices[0]?.message.content, finish: result.choices[0]?.finishReason, usage: result.usage },
    null, 2,
  ));
}

const [command, model] = process.argv.slice(2);
try {
  if (command === "balance") await balance();
  else if (command === "chat") await chat(model);
  else console.error("Usage: openrouter-check.mjs balance | chat [model]");
} catch (error) {
  // The error body says what to do about a 401, 402 or 429.
  console.error(error.statusCode ?? "", error.body ?? error.message);
  process.exitCode = 1;
}
