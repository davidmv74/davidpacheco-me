import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { db } from "@/lib/db";

/**
 * Sign-in for the one person who uses the private board.
 *
 * The password is IDEAS_PASSWORD, set in Vercel. Signing in leaves a signed,
 * expiring cookie. The signing key is made from the password and the database
 * address, so changing either one signs every device out.
 */

// "__Host-" makes browsers refuse this cookie from any other subdomain.
const COOKIE = "__Host-ideas";
/** Only tells the menu to show the tab. It opens nothing. */
const TAB_COOKIE = "ideas-tab";
const DAYS = 30;
const MIN_PASSWORD = 12;
const MAX_TRIES = 8;

const digest = (text: string) => createHash("sha256").update(text).digest();
const same = (a: string, b: string) => timingSafeEqual(digest(a), digest(b));

/** The password, or null when sign-in isn't set up. A short one counts as not set up. */
function password(): string | null {
  const value = process.env.IDEAS_PASSWORD ?? "";
  return value.length >= MIN_PASSWORD && process.env.DATABASE_URL ? value : null;
}

export const signInReady = () => password() !== null;

function sign(expires: string, secret: string) {
  const key = digest(JSON.stringify([secret, process.env.DATABASE_URL]));
  return createHmac("sha256", key).update(`ideas:${expires}`).digest("base64url");
}

export async function isOwner(): Promise<boolean> {
  const token = (await cookies()).get(COOKIE)?.value;
  const secret = password();
  if (!token || !secret) return false;
  const [expires, signature, ...rest] = token.split(".");
  if (!/^\d+$/.test(expires) || !signature || rest.length) return false;
  return same(signature, sign(expires, secret)) && Number(expires) > Date.now();
}

export type SignInResult = "ok" | "wrong" | "wait" | "not-ready";

export async function signInWith(attempt: string): Promise<SignInResult> {
  const secret = password();
  if (!secret) return "not-ready";

  // Vercel sets x-real-ip itself, so a visitor can't pick their own.
  const visitor = createHmac("sha256", digest(secret))
    .update((await headers()).get("x-real-ip") ?? "unknown")
    .digest("hex");
  await db().query("delete from sign_in_attempts where at < now() - interval '1 day'");
  // Written down before checking, so many tries at once can't slip past the limit.
  await db().query("insert into sign_in_attempts (visitor) values ($1)", [visitor]);
  const { rows } = await db().query<{ n: number }>(
    "select count(*)::int as n from sign_in_attempts where visitor = $1 and at > now() - interval '15 minutes'",
    [visitor],
  );
  if (rows[0].n > MAX_TRIES) return "wait";
  if (!same(attempt, secret)) return "wrong";
  await db().query("delete from sign_in_attempts where visitor = $1", [visitor]);

  const maxAge = DAYS * 24 * 60 * 60;
  const expires = String(Date.now() + maxAge * 1000);
  const options = { secure: true, sameSite: "lax", path: "/", maxAge } as const;
  const jar = await cookies();
  jar.set(COOKIE, `${expires}.${sign(expires, secret)}`, { ...options, httpOnly: true });
  jar.set(TAB_COOKIE, "1", options);
  return "ok";
}

export async function signOutHere() {
  const jar = await cookies();
  // Browsers ignore a "__Host-" cookie, even one that clears it, unless it is secure.
  jar.set(COOKIE, "", { secure: true, httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 });
  jar.set(TAB_COOKIE, "", { secure: true, sameSite: "lax", path: "/", maxAge: 0 });
}
