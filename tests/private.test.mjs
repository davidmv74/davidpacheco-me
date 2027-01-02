// Checks that a signed-out visitor gets nothing from the private board.
//
//   BASE_URL=http://localhost:3000 npm run test:private
//
// Safe to run against the live site. Add IDEAS_PASSWORD to also check that signing in works
// and that cards can be added, changed and undone. That part writes one made-up card, so it
// refuses to run anywhere but localhost.
import assert from "node:assert/strict";
import { after, test } from "node:test";

const BASE = (process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const PASSWORD = process.env.IDEAS_PASSWORD;
const COOKIE = "__Host-ideas";
const json = { "Content-Type": "application/json" };

const ask = (path, options = {}) => fetch(BASE + path, { redirect: "manual", ...options });
const card = JSON.stringify({ title: "Made-up test card" });
const DOORS = [
  ["GET", "/api/ideas"],
  ["POST", "/api/ideas", card],
  ["PATCH", "/api/ideas/1", card],
  ["DELETE", "/api/ideas/1"],
  ["GET", "/api/ideas/1/talk"],
  ["POST", "/api/ideas/1/talk", JSON.stringify({ text: "Hello" })],
  ["PATCH", "/api/ideas/1/talk/1", JSON.stringify({ used: true })],
  ["POST", "/api/ideas/1/talk/1"],
  ["GET", "/api/ideas/inbox"],
  ["POST", "/api/ideas/inbox"],
  ["POST", "/api/ideas/inbox/spark"],
  ["PUT", "/api/ideas/inbox", JSON.stringify({ topics: [] })],
  ["PATCH", "/api/ideas/inbox/1", JSON.stringify({ answer: "no" })],
];
const later = Date.now() + 86_400_000;
const FAKES = {
  "no cookie": undefined,
  "an empty cookie": `${COOKIE}=`,
  "a made-up cookie": `${COOKIE}=${later}.${"A".repeat(43)}`,
  "a cookie with no signature": `${COOKIE}=${later}`,
  "only the tab cookie": "ideas-tab=1",
};

for (const [name, cookie] of Object.entries(FAKES)) {
  test(`${name} opens nothing`, async () => {
    const headers = cookie ? { cookie } : {};
    for (const [method, path, body] of DOORS) {
      const r = await ask(path, { method, body, headers: { ...json, ...headers } });
      assert.equal(r.status, 401, `${method} ${path}`);
      assert.deepEqual(await r.json(), { error: "Sign in first." });
      assert.match(r.headers.get("cache-control"), /no-store/);
    }
    const page = await (await ask("/ideas", { headers })).text();
    assert.ok(!page.includes('class="station"'), "the board was sent");
    assert.ok(page.includes("This page is private"), "the sign-in page is missing");
  });
}

test("only the daily schedule can start the feeds", async () => {
  for (const authorization of [undefined, "Bearer ", "Bearer undefined", "Bearer wrong"]) {
    const r = await ask("/api/feeds", { headers: authorization ? { authorization } : {} });
    assert.equal(r.status, 401, authorization);
    assert.deepEqual(await r.json(), { error: "Not allowed." });
  }
});

test("the public site never mentions the page", async () => {
  for (const path of ["/", "/agents", "/sitemap.xml", "/llms.txt", "/rss.xml", "/robots.txt"]) {
    const text = await (await ask(path)).text();
    assert.ok(!/href="\/ideas|\.me\/ideas/.test(text), path);
  }
  assert.match(await (await ask("/ideas")).text(), /<meta name="robots" content="noindex/);
});

const local = /^http:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(BASE);
test("signed in", { skip: !PASSWORD ? "no password given" : !local && "only on localhost" }, async (t) => {
  // The form's own request is checked in a browser; here the cookie is made the way lib/owner.ts makes it.
  const { createHash, createHmac } = await import("node:crypto");
  const sign = (expires, password = PASSWORD) =>
    createHmac(
      "sha256",
      createHash("sha256")
        .update(JSON.stringify([password, process.env.DATABASE_URL]))
        .digest(),
    )
      .update(`ideas:${expires}`)
      .digest("base64url");
  const as = (expires, signature) => ({ ...json, cookie: `${COOKIE}=${expires}.${signature}` });
  const me = as(later, sign(later));
  const send = (method, path, body, headers = me) => ask(path, { method, headers, body: body && JSON.stringify(body) });
  const find = async (id) => (await (await send("GET", "/api/ideas")).json()).cards.find((c) => c.id === id);
  const title = `Made-up card ${Date.now()}`;
  let id;
  after(() => id && send("DELETE", `/api/ideas/${id}`));

  await t.test("an expired, altered or old-password cookie is refused", async () => {
    const past = Date.now() - 1000;
    for (const headers of [
      as(past, sign(past)),
      as(later + 1, sign(later)),
      as(later, sign(later, "an older password")),
    ])
      assert.equal((await send("GET", "/api/ideas", undefined, headers)).status, 401);
  });
  await t.test("a card can be added, moved and archived", async () => {
    const r = await send("POST", "/api/ideas", { title, line: 1, step: 1, due: "2030-02-03" });
    assert.equal(r.status, 200);
    id = (await r.json()).id;
    assert.equal((await send("PATCH", `/api/ideas/${id}`, { step: 2, scope: "Small", s0: "4" })).status, 200);
    assert.equal((await send("PATCH", `/api/ideas/${id}`, { hold: "no", why: "Testing" })).status, 200);
    const saved = await find(id);
    assert.deepEqual(
      [saved.title, saved.step, saved.due, saved.scope, saved.s0, saved.s1, saved.hold, saved.why],
      [title, 2, "2030-02-03", "Small", "4", "", "no", "Testing"],
    );
  });
  await t.test("bad changes are refused and change nothing", async () => {
    const was = await find(id);
    for (const bad of [
      { title: " " },
      { step: 99 },
      { line: 7 },
      { id: "1" },
      { is_public: true },
      { due: "2030-02-31" },
      { s0: "9" },
      { link: "javascript:alert(1)" },
      { title: 5 },
      [],
      null,
    ])
      assert.equal((await send("PATCH", `/api/ideas/${id}`, bad)).status, 400, JSON.stringify(bad));
    assert.equal(
      (await send("POST", "/api/ideas", { title: title.toUpperCase() + "!", line: 1, step: 1 })).status,
      409,
    );
    assert.equal((await send("PATCH", "/api/ideas/999999999", { title })).status, 404);
    assert.deepEqual(await find(id), was);
  });
  await t.test("another site or subdomain can't make changes", async () => {
    for (const from of ["same-site", "cross-site"])
      assert.equal(
        (await send("DELETE", `/api/ideas/${id}`, undefined, { ...me, "sec-fetch-site": from })).status,
        403,
      );
  });
  await t.test("a card that was just added can be undone", async () => {
    assert.equal((await send("DELETE", `/api/ideas/${id}`)).status, 200);
    assert.equal(await find(id), undefined);
    id = undefined;
  });
});
