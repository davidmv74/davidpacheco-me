// Checks how feeds are read, filtered and ranked. Everything here is made up. Run with: npm run test:feeds
import assert from "node:assert/strict";
import { test } from "node:test";
import { fitIn, MODEL, requestFor, versionOf } from "../lib/feeds/question.ts";
import { addDays, deadlineIn, linkKey, readSource, ruleAgainst, scoreFind } from "../lib/feeds/read.ts";

const TODAY = "2027-01-02";
const rss = (items) => `<?xml version="1.0"?><rss version="2.0"><channel><title>T</title>${items}</channel></rss>`;
const source = (read, kind = "news") => ({ id: "s", name: "S", kind, read, url: "https://example.com" });

test("RSS: text comes out plain, with one key per page", () => {
  const entry = `<item><title>Solar &amp; storage: R&#38;D &lt;b&gt;</title>
    <link>https://www.example.com/a/?utm_source=rss&#038;id=7</link><pubDate>Wed, 30 Dec 2026 11:00:00 +0000</pubDate>
    <description><![CDATA[<img src="x" onerror="alert(1)"><script>bad()</script><p>It&#8217;s <b>new</b>&nbsp;here.</p>]]></description></item>`;
  const finds = readSource(source("rss"), rss(entry + entry), TODAY);
  assert.deepEqual(finds, [
    {
      key: "example.com/a?id=7",
      title: "Solar & storage: R&D",
      summary: "It’s new here.",
      url: "https://www.example.com/a/?id=7",
      published: "2026-12-30",
      closes: null,
    },
  ]);
});

test("entries with no name or an unsafe address are dropped, and a page that isn't a feed is refused", () => {
  const bad = `<item><title>T</title><link>javascript:alert(1)</link></item><item><title></title><link>https://example.com/b</link></item>`;
  assert.deepEqual(readSource(source("rss"), rss(bad), TODAY), []);
  assert.throws(() => readSource(source("rss"), "<html><body>Just a moment</body></html>", TODAY));
  assert.throws(() => readSource(source("arxiv"), "<html></html>", TODAY));
  assert.throws(() => readSource(source("grants"), '{"errorcode":1}', TODAY));
});

test("arXiv: versions of one paper are the same paper, and an error isn't a paper", () => {
  const entry = (v) => `<entry><id>http://arxiv.org/abs/2701.00123v${v}</id><title>A
    study</title><summary>Of x &lt; y.</summary><published>2027-01-01T10:00:00Z</published></entry>`;
  const finds = readSource(source("arxiv", "paper"), `<feed>${entry(1)}${entry(2)}</feed>`, TODAY);
  assert.deepEqual(finds, [
    { key: "arxiv:2701.00123", title: "A study", summary: "Of x < y.", url: "https://arxiv.org/abs/2701.00123", published: "2027-01-01", closes: null },
  ]);
  const error = "<feed><entry><id>http://arxiv.org/api/errors#x</id><title>Error</title></entry></feed>";
  assert.throws(() => readSource(source("arxiv", "paper"), error, TODAY));
});

test("Grants.gov: dates and missing dates", () => {
  const hit = (id, closeDate) => ({ id, title: "Community &amp; tools", agency: "Made-up Agency", openDate: "12/01/2026", closeDate });
  const body = JSON.stringify({ errorcode: 0, data: { oppHits: [hit("12", "03/15/2027"), hit("13", ""), hit("../x", "")] } });
  const [a, b, ...rest] = readSource(source("grants", "grant"), body, TODAY);
  assert.deepEqual([a.key, a.title, a.closes, a.summary], ["grants:12", "Community & tools", "2027-03-15", "Offered by Made-up Agency."]);
  assert.equal(b.closes, null);
  assert.equal(rest.length, 0);
});

test("a newsletter is split into its calls", () => {
  const html = `<p>Hello. <a href="https://example.com/me">A note about me and more</a></p><ul>
    <li><p><strong><a href="https://mag.example.com/prize">The Made-Up Essay Prize</a></strong><br>Deadline: <strong>January 31</strong>. Essays on tools.</p></li>
    <li><p>Deadline: March 1, 2027. Another prize, described in full. Details <a href="https://example.com/two">here</a>.</p></li></ul>
    <p><strong>Third Press:</strong> <strong>Essays</strong><br>On maps. Deadline: 6<sup>th</sup> March 2027. Details <a href="https://example.com/3">here</a>.<br><strong>Fourth Press Award</strong><br>Deadline: 7 March 2027. Details <a href="https://example.com/4">here</a>.</p>`;
  const cards = `<div><h3>Made-Up Review wants pitches</h3><span>Deadline: March 9, 2027</span><p>See <strong>this</strong> <a href="https://example.com/5">page</a>.</p></div>`;
  const item = `<item><title>Dec</title><link>https://n.example.com/p/1</link><pubDate>Mon, 30 Nov 2026 13:00:00 GMT</pubDate><content:encoded><![CDATA[${html}]]></content:encoded></item>`;
  const more = (title) => `<item><title>${title}</title><content:encoded><![CDATA[${cards}]]></content:encoded></item>`;
  const finds = readSource({ ...source("digest", "call"), skip: "full time jobs" }, rss(item + more("Calls")), TODAY);
  assert.deepEqual(readSource({ ...source("digest", "call"), skip: "full time jobs" }, rss(more("15 Full Time Jobs")), TODAY), []);
  assert.deepEqual(
    finds.map((f) => [f.key, f.closes]),
    [
      ["mag.example.com/prize 2027-01-31", "2027-01-31"],
      ["example.com/two 2027-03-01", "2027-03-01"],
      ["example.com/3 2027-03-06", "2027-03-06"],
      ["example.com/4 2027-03-07", "2027-03-07"],
      ["example.com/5 2027-03-09", "2027-03-09"],
    ],
  );
  assert.deepEqual(
    finds.slice(2).map((f) => f.title),
    ["Third Press: Essays", "Fourth Press Award", "Made-Up Review wants pitches"],
  );
  assert.equal(finds[0].title, "The Made-Up Essay Prize");
  assert.match(finds[1].title, /^Deadline: March 1/);
});

test("deadlines", () => {
  for (const [text, day] of [
    ["Deadline: December 15", "2026-12-15"],
    ["deadline for submissions: Friday, January 15, 2027", "2027-01-15"],
    ["DEADLINE: 3rd Feb", "2027-02-03"],
    ["Closes 2027-02-28", "2027-02-28"],
    ["Deadline: February 30, 2027", null],
    ["Posted January 4, 2027", null],
    ["No deadline given", null],
  ])
    assert.equal(deadlineIn(text, "2026-11-30"), day, text);
  assert.equal(addDays("2027-02-20", 14), "2027-03-06");
});

test("only what is certain is left out", () => {
  const find = { key: "k", title: "A town tries something", summary: "", url: "https://www.example.com/x/?utm_source=a", published: "2027-01-01", closes: null };
  const rule = (change, kind = "news", have = []) => ruleAgainst({ ...find, ...change }, kind, TODAY, new Set(have));
  assert.equal(rule({}), null);
  assert.match(rule({}, "news", [linkKey("http://example.com/x")]), /already/);
  for (const title of ["Startup raises $20M for robots", "Acme secures Series B", "Acme hits $2 billion valuation"])
    assert.match(rule({ title }), /Funding/, title);
  for (const title of ["School raises questions about AI", "City raises rates 4%", "Funding for rural clinics dries up"])
    assert.equal(rule({ title }), null, title);
  assert.match(rule({ published: "2026-12-01" }), /old/);
  assert.match(rule({ closes: "2027-01-15" }, "grant"), /two weeks/);
  assert.equal(rule({ closes: "2027-01-16", published: "2026-06-01" }, "grant"), null);
});

test("topics match whole words, and the title counts double", () => {
  const find = { title: "Data centers and the grid", summary: "How gridlock slows a heat pump." };
  assert.deepEqual(scoreFind(find, ["data center", "grid", "heat pump", "lock", "art", "!"]), {
    matched: ["data center", "grid", "heat pump"],
    score: 5,
  });
});

test("the model gets the find and the topics, and its version changes with the topics", () => {
  const find = { kind: "grant", title: "T", summary: "", closes: null };
  const sent = requestFor(find, ["made-up topic"]);
  assert.equal(sent.model, MODEL);
  assert.deepEqual(sent.state, { kind: "grant", title: "T", summary: "(none given)", closes: "(no date)" });
  assert.match(sent.questions.fit.instructions, /made-up topic/);
  assert.equal(versionOf(["a"]), versionOf(["a"]));
  assert.notEqual(versionOf(["a"]), versionOf(["b"]));
});

test("an answer without a probability is never taken for a low one", () => {
  assert.equal(fitIn({ answers: { fit: { type: "noul", noul: 0 } } }), 0);
  for (const bad of [null, {}, { answers: {} }, { answers: { fit: { type: "refusal" } } }, { answers: { fit: { noul: "0.9" } } }, { answers: { fit: { noul: 2 } } }])
    assert.throws(() => fitIn(bad));
});
