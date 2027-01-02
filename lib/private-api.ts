import "server-only";
import { CardError } from "@/lib/cards";
import { isOwner } from "@/lib/owner";

const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

/** A card's number, from the address. */
export function pathId(text: string) {
  if (!/^\d{1,9}$/.test(text)) throw new CardError("That card is gone.", 404);
  return Number(text);
}

/** Every request for the board's cards goes through here, so none can skip the sign-in check. */
export async function ownerOnly(request: Request, work: () => Promise<unknown>): Promise<Response> {
  if (!(await isOwner())) return reply({ error: "Sign in first." }, 401);
  // Other subdomains count as the same site to a browser, so only this page's own requests may pass.
  const from = request.headers.get("sec-fetch-site");
  if (request.method !== "GET" && from !== null && from !== "same-origin") return reply({ error: "Not allowed." }, 403);
  try {
    return reply((await work()) ?? { ok: true });
  } catch (error) {
    if (error instanceof CardError) return reply({ error: error.message }, error.status);
    if (error instanceof SyntaxError) return reply({ error: "That change couldn’t be read." }, 400);
    // Only the code: a database error's text can quote a card.
    console.error("Cards request failed:", (error as { code?: string }).code ?? (error as Error).name);
    return reply({ error: "Something went wrong." }, 500);
  }
}
