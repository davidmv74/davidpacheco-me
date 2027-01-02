import "server-only";

/**
 * The site's one connection to AI models, through OpenRouter.
 *
 * The key is OPENROUTER_API_KEY, set in Vercel. It never reaches the browser.
 */

export const modelReady = () => Boolean(process.env.OPENROUTER_API_KEY);

/** Its message is safe to show and to log: it never quotes what was sent or what came back. */
export class ModelError extends Error {}

export type Message = { role: "system" | "user" | "assistant"; content: string };

type Ask = {
  model: string;
  messages: Message[];
  /** Includes the model's thinking, so leave room for it. */
  maxTokens: number;
  effort?: "none" | "low" | "high";
  /** Tools the model may call, or ones OpenRouter runs for it, such as web search. */
  tools?: object[];
  seconds?: number;
};

/** The most a host may charge, in dollars per million tokens. A dearer one is never used. */
const MAX_PRICE = { prompt: 1, completion: 4 };

type Reply = {
  model?: string;
  choices?: {
    message?: {
      content?: string | null;
      tool_calls?: { function?: { name?: string; arguments?: string } }[];
      annotations?: { url_citation?: { url?: string } }[];
    };
    finish_reason?: string | null;
  }[];
  usage?: { cost?: number };
};
type Failure = { error?: { code?: number | string; metadata?: { limit_source?: string } } };

function reason(status: number, limit = "") {
  if (status === 401) return "OpenRouter didn’t accept the key. Check OPENROUTER_API_KEY in Vercel.";
  if (status === 402) return "The OpenRouter account is out of credit.";
  if (status === 403 && /budget|key_limit/.test(limit)) return "The OpenRouter key has reached its spending limit.";
  if (status === 403) return "The model wouldn’t answer that.";
  if (status === 404) return "No host that keeps your text private offers this model right now.";
  if (status === 429) return "The model is busy. Try again in a minute.";
  return "The model didn’t answer. Try again in a moment.";
}

/** Sends one request to OpenRouter, such as "chat/completions". Use it for anything else OpenRouter offers. */
export async function postToOpenRouter<T>(path: string, body: object, seconds = 60): Promise<T> {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) throw new ModelError("OPENROUTER_API_KEY isn’t set yet.");
  let status: number, answer: T & Failure;
  try {
    const response = await fetch(`https://openrouter.ai/api/v1/${path}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(seconds * 1000),
      body: JSON.stringify(body),
    });
    status = response.status;
    answer = await response.json();
  } catch (error) {
    throw new ModelError((error as Error).name === "TimeoutError" ? "The model took too long. Try again." : reason(0));
  }
  // A host can fail after OpenRouter has already said OK, and then the error is in the body.
  if (status !== 200 || answer.error) {
    const { code, metadata } = answer.error ?? {};
    throw new ModelError(reason(status === 200 ? Number(code) : status, metadata?.limit_source));
  }
  return answer;
}

/** One answer from a chat model. It only goes to hosts that don't store what they are sent or train on it. */
export async function askModel({ model, messages, maxTokens, effort, tools, seconds }: Ask) {
  const body = await postToOpenRouter<Reply>(
    "chat/completions",
    {
      model,
      messages,
      max_tokens: maxTokens,
      provider: { data_collection: "deny", max_price: MAX_PRICE },
      ...(effort && { reasoning: { effort, exclude: true } }),
      ...(tools && { tools }),
    },
    seconds,
  );
  const choice = body.choices?.[0];
  if (choice?.finish_reason === "length") throw new ModelError("The model ran out of room before it finished. Try again.");
  const text = choice?.message?.content?.trim() ?? "";
  const calls = (choice?.message?.tool_calls ?? []).flatMap((c) =>
    c.function?.name ? [{ name: c.function.name, input: c.function.arguments ?? "" }] : [],
  );
  if ((!text && !calls.length) || choice?.finish_reason === "error") throw new ModelError(reason(0));
  /** The pages a web search found. */
  const links = (choice?.message?.annotations ?? []).flatMap((a) => a.url_citation?.url ?? []);
  return { text, calls, links, model: body.model ?? model, cost: body.usage?.cost ?? 0 };
}
