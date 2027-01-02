import { createHash, timingSafeEqual } from "node:crypto";
import { connection } from "next/server";
import { checkFeeds } from "@/lib/feeds/run";
import { makeSpark } from "@/lib/sparks";

export const maxDuration = 240;

const digest = (text: string) => createHash("sha256").update(text).digest();

/** Vercel calls this once a day (see vercel.json) and proves it with CRON_SECRET. Answers with counts only. */
export async function GET(request: Request) {
  await connection();
  const secret = process.env.CRON_SECRET ?? "";
  const sent = request.headers.get("authorization") ?? "";
  if (secret.length < 16 || !timingSafeEqual(digest(sent), digest(`Bearer ${secret}`)))
    return Response.json({ error: "Not allowed." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  try {
    const checks = await checkFeeds();
    // The day's check counts even when there is no spark. Opening the board tries again.
    await makeSpark().catch((error) => console.error("Spark failed:", error.code ?? error.message));
    // All of them failing is worth a red mark in Vercel's log. One is shown on the board.
    return Response.json({ checks }, { status: checks.every((c) => c.problem) ? 502 : 200 });
  } catch (error) {
    console.error("Feeds failed:", (error as { code?: string }).code ?? (error as Error).name);
    return Response.json({ error: "Something went wrong." }, { status: 500 });
  }
}
