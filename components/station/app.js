import { planetPic, createStation } from "./station";
import { FACTS, TALK_STARTS } from "@/content/ideas";
import { DECKS, LEVELS, roomOf, stepOf } from "./rooms";

// The cards: loading, saving, undo, and the panel you get when you zoom in.
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");

// Starts the board on the page that Station.tsx has drawn. Returns a function that stops it again.
export function mount() {
  const Station = createStation();
  const stop = new AbortController();
  const listen = { signal: stop.signal },
    capture = { capture: true, signal: stop.signal };
  let cards = new Map(),
    ready = false,
    pending = 0,
    edits = 0,
    last = null;
  // sel is the card you're looking at, list is a room ("1-2"), a finished shelf ("1-4"), the airlock ("no") or the Inbox ("in").
  // browse is how the ideas in the Forming room are searched, filtered and sorted.
  const ui = {
    sel: null,
    list: null,
    open: null,
    browse: { q: "", show: "forming", sector: "", min: "", sort: "best" },
  };
  // Sparks are kept like cards, so that talking about one works the same, but they are never listed as ideas.
  const items = () => [...cards.values()].filter((i) => !i.spark);
  const sparks = () => [...cards.values()].filter((i) => i.spark).sort((a, b) => b.spark.day.localeCompare(a.spark.day));
  // What the feeds brought in, or null until it has loaded.
  let inbox = null,
    checking = false,
    // Today's spark is on its way.
    sparking = false,
    sparkTried = 0;
  const first = (l) => DECKS[l].rooms[0].step;
  const get = (id) => cards.get(id);
  const live = (i) => !i.hold;
  // What makes a good video, each from 0 to 5. The show's own two questions count double.
  const SHOW = [
    ["Why it took hold there", 2],
    ["What it takes elsewhere", 2],
    ["Would surprise someone", 1],
    ["Something to show or try", 1],
    ["Strong evidence", 1],
  ];
  const marks = (i) => SHOW.map((_, k) => (i["s" + k] === undefined || i["s" + k] === "" ? null : +i["s" + k]));
  const rate = (i) => {
    const m = marks(i);
    return m.includes(null) ? 0 : m.reduce((a, x, k) => a + x * SHOW[k][1], 0) / 7;
  };
  const score = (i) => (i.scores ? [...i.scores].reduce((a, c) => a + +c, 0) / 6 : 0);
  const stepName = (i) => stepOf(i.line, i.step).name;
  const where = (i) =>
    DECKS[i.line].one +
    ", " +
    (i.hold === "no" ? "archived" : i.hold === "later" ? "kept for later" : stepName(i).toLowerCase());
  const hidden = (i) => !i.line && i.step < 2;
  const onBoard = (i) => live(i) && !hidden(i) && roomOf(i.line, i.step);
  const waiting = () =>
    items()
      .filter((i) => onBoard(i) && roomOf(i.line, i.step).ask)
      .sort((a, b) => a.line - b.line || a.step - b.step || rate(b) - rate(a));
  const day = (d) => {
    const [y, m, n] = d.split("-").map(Number);
    return new Date(y, m - 1, n).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };

  // Saving. A change shows at once, then goes to the server. Each card's changes are sent in order,
  // and one that can't get through is tried again until it does.
  const status = (t) => {
    $("save").textContent = t;
  };
  const queue = new Map();
  // A new card gets its number from the database. Until the next visit, this page keeps its own id for it.
  const numbers = new Map(),
    ours = new Map();
  const pause = (ms) => new Promise((done) => setTimeout(done, ms));
  function send(id, method, body) {
    pending++;
    edits++;
    status("Saving…");
    const job = (queue.get(id) || Promise.resolve())
      .then(() => deliver(id, method, body))
      .then((refused) => {
        pending--;
        if (stop.signal.aborted) return;
        if (refused) {
          tell(refused);
          wrong = true;
        }
        if (pending) return;
        status("Saved");
        // Something was refused, so show what is really stored.
        if (wrong) load();
      });
    queue.set(id, job);
  }
  let wrong = false;
  // Resolves to nothing once it is stored, or to the reason if the server won't take it.
  async function deliver(id, method, body) {
    for (let wait = 1000; ; wait = Math.min(wait * 2, 30000)) {
      const number = numbers.get(id);
      // The card itself was refused, so there is nothing to change.
      if (method !== "POST" && !number) return null;
      try {
        const r = await fetch("/api/ideas" + (method === "POST" ? "" : "/" + number), {
          method,
          headers: { "Content-Type": "application/json" },
          body: body && JSON.stringify(body),
        });
        if (r.ok) {
          if (method === "POST") {
            const made = (await r.json()).id;
            numbers.set(id, made);
            ours.set(made, id);
          }
          return null;
        }
        if (r.status === 400 || r.status === 404 || r.status === 409) return (await r.json()).error;
        status(r.status === 401 ? "Not saved. Sign in again in another tab." : "Not saved yet. Trying again…");
      } catch {
        status("Not saved yet. Trying again…");
      }
      await pause(wait);
    }
  }
  async function load() {
    const before = edits;
    let r;
    try {
      r = await fetch("/api/ideas", { cache: "no-store" });
      // The sign-in ran out: the page itself shows the way back in.
      if (r.status === 401) return ready ? status("You’re signed out. Reload to sign in.") : location.reload();
      if (!r.ok) throw new Error();
      r = await r.json();
    } catch {
      return status(
        ready ? "Can’t reach your cards right now" : "Your cards didn’t load. Reload the page to try again.",
      );
    }
    // Something changed while this was on its way, so it is already old.
    if (stop.signal.aborted || pending || edits !== before) return;
    wrong = false;
    cards = new Map(
      r.cards.map((card) => {
        const id = ours.get(card.id) || card.id;
        numbers.set(id, card.id);
        return [id, { ...card, id }];
      }),
    );
    // The ideas that grew from your own words come first, once there are any.
    if (!ready && items().some(SHOW_IDEAS.grown[1])) Object.assign(ui.browse, { show: "grown", sort: "new" });
    ready = true;
    status("Saved");
    draw();
  }
  // The Inbox. The server picks what is shown, so each change is sent first and then the list is asked for again.
  async function ask(path, method, body) {
    let r;
    try {
      r = await fetch("/api/ideas/inbox" + path, {
        method,
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: body && JSON.stringify(body),
      });
    } catch {
      throw new Error("Can’t reach the Inbox right now.");
    }
    const answer = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(answer.error || "Something went wrong.");
    return answer;
  }
  async function loadInbox() {
    try {
      const x = await ask("", "GET");
      if (stop.signal.aborted) return;
      inbox = x;
    } catch {
      // The rest of the board works without it. What was there before stays.
    }
    if (!stop.signal.aborted) draw();
    if (inbox?.due) newSpark();
  }
  // Today's spark makes itself: the first time the board is open that day, if the morning's schedule hasn't made it.
  async function newSpark() {
    // A failed one isn't worth a message. It is tried again in an hour, or when the page is opened again.
    if (sparking || Date.now() - sparkTried < 3600000) return;
    sparking = true;
    sparkTried = Date.now();
    draw();
    try {
      await ask("/spark", "POST");
      if (!stop.signal.aborted && !pending) await load();
    } catch {}
    sparking = false;
    if (!stop.signal.aborted) await loadInbox();
  }
  // Resolves to true if it worked. If not, the reason is shown.
  async function tryInbox(...request) {
    try {
      await ask(...request);
      return !stop.signal.aborted;
    } catch (e) {
      if (!stop.signal.aborted) tell(e.message);
      return false;
    } finally {
      await loadInbox();
    }
  }
  async function answer(id, to, say) {
    const at = inbox.finds.findIndex((f) => f.id === id);
    // It leaves the list at once, so a second press can't land on it.
    if (at >= 0) inbox.finds.splice(at, 1);
    draw();
    if (!(await tryInbox("/" + id, "PATCH", { answer: to }))) return;
    if (say) keep(say, { find: id });
    // Keeping one makes a card, and undoing that takes it away.
    if (to !== "no" && !pending) load();
  }
  // "Talk it through". What was said is kept per card while the page is open; drafts too, so closing a card loses nothing.
  const talks = new Map(),
    drafts = new Map(),
    // Cards with a request on its way, and what was asked.
    asking = new Map();
  // The server has already taken out every address that no search found.
  const linked = (text) =>
    esc(text).replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  async function talk(id, path = "", method = "GET", body) {
    const number = numbers.get(id);
    if (!number) throw new Error("This card is still being saved. Try again in a moment.");
    let r;
    try {
      r = await fetch(`/api/ideas/${number}/talk${path}`, {
        method,
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: body && JSON.stringify(body),
      });
    } catch {
      throw new Error("Can’t reach the board right now. Try again in a moment.");
    }
    const answer = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(answer.error || "That didn’t work. Try again in a moment.");
    if (!stop.signal.aborted) talks.set(id, answer);
  }
  async function loadTalk(id) {
    try {
      await talk(id);
    } catch (e) {
      // Keep what was there. With nothing to show, say why.
      if (!talks.get(id)?.messages) talks.set(id, { problem: e.message });
    }
    fillTalk();
  }
  async function saySomething(id, text) {
    text = text.trim();
    if (!text || asking.has(id)) return;
    const typed = drafts.get(id) || "";
    asking.set(id, text);
    // A starter leaves what you were writing alone.
    if (typed.trim() === text) drafts.delete(id);
    fillTalk();
    try {
      await talk(id, "", "POST", { text });
    } catch (e) {
      if (stop.signal.aborted) return;
      if (!drafts.get(id)) drafts.set(id, text);
      talks.set(id, { ...talks.get(id), failed: e.message });
    }
    asking.delete(id);
    fillTalk();
  }
  // Used: true puts it on this card, false brings the old version back, and "new" makes it a card of its own.
  async function takeOffer(id, message, used) {
    if (asking.has(id)) return;
    asking.set(id, "");
    fillTalk();
    try {
      // Anything you just typed on the card goes first, so this can't be overwritten by it.
      await queue.get(id);
      if (used === "new") await talk(id, "/" + message, "POST");
      else await talk(id, "/" + message, "PATCH", { used });
      if (!stop.signal.aborted)
        tell(used === "new" ? "Saved as a new idea." : used ? "The card has the new version." : "The card is back to how it was.");
    } catch (e) {
      if (!stop.signal.aborted) tell(e.message);
    }
    asking.delete(id);
    if (stop.signal.aborted) return;
    fillTalk();
    if (!pending) load();
  }
  // Only this part of the panel, so the box you type in keeps its place.
  function fillTalk() {
    const box = $("talk"),
      id = ui.sel;
    if (!box || !id || box.dataset.id !== id) return;
    const t = talks.get(id),
      said = t?.messages || [],
      spark = !!get(id)?.spark,
      busy = asking.has(id),
      asked = asking.get(id),
      input = box.querySelector("textarea"),
      log = box.querySelector("[role=log]");
    if (document.activeElement !== input || !input.value || !drafts.get(id)) input.value = drafts.get(id) || "";
    const offer = (m) => {
      const d = `data-id="${esc(id)}" data-m="${esc(m.id)}"${busy ? " disabled" : ""}`,
        own = m.savedAs && (ours.get(m.savedAs) || m.savedAs);
      return `<div class="offer"><b>${esc(m.offer.title)}</b><p>${esc(m.offer.note)}</p><div class="row">${
        own
          ? `<button class="pill" data-do="open" data-id="${esc(own)}">Open the new idea</button>`
          : m.used
            ? ""
            : `<button class="pill go" data-do="version" ${d} data-used="new">Save as a new idea</button>`
      }${own || spark ? "" : `<button class="pill" data-do="version" ${d} data-used="${m.used ? "" : "1"}">${m.used ? "Go back to the old version" : "Put it on this card"}</button>`}</div></div>`;
    };
    const html =
      said.map((m) => `<div class="said${m.mine ? " mine" : ""}"><p>${m.mine ? esc(m.text) : linked(m.text)}</p>${m.offer ? offer(m) : ""}</div>`).join("") +
      (asked ? `<div class="said mine"><p>${esc(asked)}</p></div><p class="dim">Thinking. It takes longer when it looks things up.</p>` : "") +
      (t?.failed && !busy ? `<p class="failed">${esc(t.failed)}</p>` : "");
    const more = log.childElementCount && log.innerHTML.length < html.length;
    log.innerHTML = html;
    if (more) log.lastElementChild?.scrollIntoView({ block: "nearest" });
    box.querySelector(".starts").innerHTML =
      t?.ready && !said.length && !busy && !spark
        ? TALK_STARTS.map((s) => `<button class="pill" data-do="start" data-id="${esc(id)}">${s}</button>`).join("")
        : "";
    box.querySelector(".about").textContent = !t
      ? "Opening…"
      : t.problem || !t.messages
        ? "The conversation didn’t open. " + (t.problem || "")
        : !t.ready
          ? "It needs an OpenRouter key before it can answer."
          : `${t.model} answers. It sees what you said about other cards and can look up what exists.${t.cost ? ` This conversation has cost ${t.cost < 0.01 ? "under a cent" : "$" + t.cost.toFixed(2)}.` : ""}`;
    box.querySelector("form button").disabled = busy || !t?.ready;
  }
  // Changes made on another device show up when you come back to this one.
  document.addEventListener(
    "visibilitychange",
    () => {
      if (document.hidden) return;
      if (!pending) load();
      loadInbox();
    },
    listen,
  );
  addEventListener(
    "beforeunload",
    (e) => {
      if (pending) e.preventDefault();
    },
    listen,
  );
  let down = false,
    late = false;
  document.addEventListener(
    "pointerdown",
    () => {
      down = true;
    },
    capture,
  );
  for (const e of ["pointerup", "pointercancel", "dragend"])
    document.addEventListener(
      e,
      () =>
        setTimeout(() => {
          down = false;
          if (late) {
            late = false;
            draw();
          }
        }, 30),
      capture,
    );
  // say: what the message at the bottom says, next to Undo.
  function keep(say, undo) {
    last = undo;
    $("toast").hidden = false;
    $("toast").firstElementChild.textContent = say;
    $("toast").lastElementChild.hidden = false;
  }
  function change(id, patch, say) {
    const was = cards.get(id);
    const back = Object.fromEntries(Object.keys(patch).map((k) => [k, was[k]]));
    if (say) keep(say, { id, back });
    cards.set(id, { ...was, ...patch, at: Date.now() });
    send(id, "PATCH", patch);
    // Leaving a field by pressing a button: wait for that press, or redrawing would swallow it.
    if (down) late = true;
    else draw();
  }
  function add(card, say) {
    const id = "n" + crypto.randomUUID();
    const full = {
      note: "",
      link: "",
      hold: "",
      due: "",
      scope: "",
      fix: "",
      went: "",
      why: "",
      s0: "",
      s1: "",
      s2: "",
      s3: "",
      s4: "",
      ...card,
    };
    cards.set(id, { ...full, id, at: Date.now() });
    keep(say, { id, back: null });
    send(id, "POST", full);
    return id;
  }
  function go(id, to) {
    const i = get(id);
    if (!i) return;
    ui.sel = null;
    if (to === "no" || to === "later")
      return change(
        id,
        { hold: to },
        i.title + (to === "no" ? " went out the airlock. It’s archived." : " is kept for later."),
      );
    if (i.line === to[0] && i.step === to[1] && !i.hold) return draw();
    const r = roomOf(...to);
    if (r && r.closed) {
      tell(r.closed);
      return draw();
    }
    change(id, { line: to[0], step: to[1], hold: "" }, `${i.title} moved to ${stepOf(...to).name}.`);
  }
  function tell(t) {
    last = null;
    $("toast").hidden = false;
    $("toast").firstElementChild.textContent = t;
    $("toast").lastElementChild.hidden = true;
  }
  const key = (t) => {
    try {
      const u = new URL(t);
      if (/^https?:$/.test(u.protocol)) {
        for (const k of [...u.searchParams.keys()]) if (/^utm_|^fbclid$|^gclid$/.test(k)) u.searchParams.delete(k);
        return u.host.replace(/^www\./, "") + u.pathname.replace(/\/$/, "") + u.search;
      }
    } catch {}
    return t
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
  };

  // Browsing ideas, in the panel of the Forming room.
  const forming = (i) => live(i) && hidden(i);
  const SHOW_IDEAS = {
    grown: ["Your remarks", (i) => live(i) && !!i.grew],
    forming: ["Forming", forming],
    board: ["On the station", (i) => onBoard(i)],
    later: ["Kept for later", (i) => i.hold === "later"],
    no: ["Archived", (i) => i.hold === "no"],
    all: ["All ideas", () => true],
  };
  // The rest of the ways to sort are the six things each idea is scored on, in the order of FACTS.
  const SORTS = { best: "Best score first", new: "Newest first", name: "A to Z" };
  const BY_FACT = ["Most new", "Most useful", "Most interesting", "Most to learn", "Best story", "Most asked for"];
  const NO_SECTOR = "No sector yet";
  const ideas = () => items().filter((i) => i.line === 0 || i.n);
  const sectorOf = (i) => i.sector || NO_SECTOR;
  const points = (i) => (/^\d$/.test(ui.browse.sort) ? (i.scores ? i.scores[ui.browse.sort] : 0) : score(i));
  function found() {
    const { q, show, sector, min, sort } = ui.browse,
      words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const number = (i) => Number(numbers.get(i.id)) || Infinity;
    return ideas()
      .filter(SHOW_IDEAS[show][1])
      .filter((i) => (!sector || sectorOf(i) === sector) && (!min || score(i) >= +min))
      .filter((i) => {
        const text = [i.title, i.note, i.part, i.sector, i.src, i.n].join(" ").toLowerCase();
        return words.every((w) => text.includes(w));
      })
      .sort((a, b) =>
        sort === "name"
          ? a.title.localeCompare(b.title)
          : sort === "new"
            ? number(b) - number(a)
            : points(b) - points(a) || score(b) - score(a),
      );
  }
  const ideaRow = (i) => {
    const d = `data-id="${esc(i.id)}"`,
      n = points(i),
      button = forming(i)
        ? `<button class="pill" data-do="go" ${d} data-to="0-2" aria-label="Start ${esc(i.title)}">Start it</button>`
        : i.hold
          ? `<button class="pill" data-do="back" ${d} aria-label="Bring back ${esc(i.title)}">Bring it back</button>`
          : "";
    return `<div class="idea"><span class="n">${i.scores ? (Number.isInteger(n) && /^\d$/.test(ui.browse.sort) ? n : n.toFixed(1)) : "–"}</span><button class="open" data-do="open" ${d}><b>${esc(i.title)}</b><span>${esc(i.note)}</span><small>${esc(sectorOf(i))}${forming(i) ? "" : ". " + esc(where(i))}</small></button>${button}</div>`;
  };
  // Only the results, so the search box keeps its place while you type.
  function fillIdeas() {
    const x = found(),
      { q, sector, min } = ui.browse;
    $("count").textContent = x.length === 1 ? "1 idea" : x.length + " ideas";
    $("clear").hidden = !q && !sector && !min;
    $("found").innerHTML =
      x.map(ideaRow).join("") || '<p class="dim" style="padding:20px 0">No idea fits all of that.</p>';
  }
  function browser() {
    const all = ideas(),
      b = ui.browse,
      sectors = [...new Set(all.map(sectorOf))].sort(
        (x, y) => (x === NO_SECTOR) - (y === NO_SECTOR) || x.localeCompare(y),
      ),
      pick = (name, label, options) =>
        `<select data-b="${name}" aria-label="${label}">${options.map(([v, t]) => `<option value="${esc(v)}"${String(v) === b[name] ? " selected" : ""}>${esc(t)}</option>`).join("")}</select>`;
    return `<input data-b="q" type="search" aria-label="Search ideas" placeholder="Search ideas" value="${esc(b.q)}"><div class="picks">${pick(
      "show",
      "Which ideas",
      Object.entries(SHOW_IDEAS).map(([v, [t, f]]) => [v, `${t} (${all.filter(f).length})`]),
    )}${pick("sector", "Sector", [["", "Every sector"], ...sectors.map((x) => [x, x])])}${pick("min", "Score", [
      ["", "Any score"],
      ["4", "4 and up"],
      ["3.5", "3.5 and up"],
      ["3", "3 and up"],
    ])}${pick("sort", "Sort by", [...Object.entries(SORTS), ...BY_FACT.map((t, k) => [k, t])])}</div><p class="tally"><span id="count" role="status"></span><button class="link" id="clear" data-do="clear">Clear filters</button></p><div id="found"></div>`;
  }
  const btns = (i) => {
    const r = roomOf(i.line, i.step);
    return [r.yes, r.no]
      .map(
        ([t, to], n) =>
          `<button class="pill${n ? "" : " yes"}" data-do="go" data-id="${esc(i.id)}" data-to="${Array.isArray(to) ? to.join("-") : to}">${t}</button>`,
      )
      .join("");
  };
  const backTo = () =>
    `<button class="link" data-do="close">${ui.sel && ui.list ? "Back to the list" : "Back to the station"}</button>`;
  const web = (u) => /^https?:\/\//.test(u || "");
  const row = (i, r) =>
    `<div class="item"><button class="open" data-do="open" data-id="${esc(i.id)}">${planetPic(i, 46)}<span>${esc(i.title)}${i.line === 3 && r ? `<small>${rate(i) ? rate(i).toFixed(1) + " out of 5" : "Not scored yet"}</small>` : i.due ? `<small>Due ${esc(day(i.due))}</small>` : ""}</span></button>${r && r.ask ? `<button class="pill yes" data-do="go" data-id="${esc(i.id)}" data-to="${r.yes[1].join("-")}" aria-label="${esc(r.yes[0] + ", " + i.title)}">${r.yes[0]}</button>` : ""}</div>`;
  const grewFrom = (i) => {
    const from = i.grew && get(ours.get(i.grew.from) || i.grew.from);
    if (!from) return "";
    return `<div class="grew"><p class="dim">Grew from what you said about <button class="link" data-do="open" data-id="${esc(from.id)}">${esc(from.title)}</button></p>${i.grew.words ? `<blockquote>${esc(i.grew.words)}</blockquote>` : ""}</div>`;
  };
  function cardPanel(i) {
    const d = `data-id="${esc(i.id)}"`,
      r = !i.hold && roomOf(i.line, i.step),
      has = (f) => r && r.fields && r.fields.includes(f),
      tryIt = i.line === 1 && i.step === 2 && !i.hold,
      open = (k) => (ui.open === k ? " open" : "");
    const scope = has("scope")
        ? `<label>Scope<textarea data-f="scope" ${d} rows="2" placeholder="What it must do, and what you could cut">${esc(i.scope)}</textarea></label>`
        : "",
      due = has("due") ? `<label>Deadline<input data-f="due" ${d} type="date" value="${esc(i.due)}"></label>` : "",
      ahead = i.line === 0 && i.step === 3 && !i.hold;
    return `${backTo()}${onBoard(i) ? "" : `<div style="margin-left:-8px">${planetPic(i, 96)}</div>`}
<p class="where${r && r.ask ? " you" : ""}">${i.n ? "Idea " + i.n + ". " : ""}${esc(where(i))}${i.due && !ahead ? ", due " + esc(day(i.due)) : ""}</p><h2>${esc(i.title)}</h2>${i.note ? `<p class="note">${esc(i.note)}</p>` : ""}${grewFrom(i)}
${tryIt ? (web(i.link) ? `<a class="pill go" href="${esc(i.link)}" target="_blank" rel="noopener" style="display:inline-block;margin-top:16px;text-decoration:none">Open it and try it</a>` : '<p class="dim" style="margin-top:10px">Add its link under Edit and a button to open it appears here.</p>') : web(i.link) ? `<a href="${esc(i.link)}" target="_blank" rel="noopener" style="display:inline-flex;align-items:center;min-height:44px">Open the link</a>` : ""}
${tryIt || (i.line === 1 && i.fix) ? `<label>${tryIt ? "What’s not right?" : "To fix"}<textarea data-f="fix" ${d} rows="3" placeholder="One thing per line">${esc(i.fix)}</textarea></label>` : ""}${ahead ? scope + due : ""}
${i.hold ? `<div class="row big" style="margin-top:18px"><button class="pill go" data-do="back" ${d}>Bring it back</button></div>` : r && r.ask ? `<p class="q">${r.ask}</p><div class="row big">${btns(i)}</div>` : hidden(i) ? `<div class="row big" style="margin-top:18px"><button class="pill go" data-do="go" ${d} data-to="0-2">Start it</button></div>` : ""}
${!i.hold && !r ? `<label>How did it go?<textarea data-f="went" ${d} rows="3" placeholder="What worked, what didn’t, what people said">${esc(i.went)}</textarea></label><div class="row" style="margin-top:14px"><button class="pill" data-do="follow" ${d}>Start something new from this</button></div>` : ""}
${i.hold === "no" ? `<label>Why you set it aside<input data-f="why" ${d} value="${esc(i.why)}" placeholder="Optional"></label>` : ""}
${i.line === 3 ? `<details data-k="score"${open("score")}><summary>${rate(i) ? "Scored " + rate(i).toFixed(1) + " out of 5" : "Score it"}</summary><div><p class="dim">${rate(i) ? (rate(i) < 3.5 ? "Under 3.5, so it needs a better angle before you pick it." : "Good enough to pick from.") : "It counts once all five are filled in. The first two count double."}</p>${SHOW.map(([t], k) => `<label class="mark"><span>${t}</span><select data-f="s${k}" ${d}><option value="">–</option>${[0, 1, 2, 3, 4, 5].map((x) => `<option${marks(i)[k] === x ? " selected" : ""}>${x}</option>`).join("")}</select></label>`).join("")}</div></details>` : ""}
${i.n ? `<details data-k="facts"${open("facts")}><summary>Scored ${score(i).toFixed(1)} out of 5</summary><div><p class="dim">${i.n < 18 ? "From your doc, except “Asked for”" : "Claude’s first guess"}</p><div class="facts">${FACTS.map((f, k) => `<div>${f}<b>${i.scores[k]}</b></div>`).join("")}</div><p class="dim" style="margin-top:12px">${i.n < 18 ? "First test" : "Part worth borrowing"}</p><p>${esc(i.part)}</p>${i.src ? `<p class="dim" style="margin-top:10px">Sparked by ${esc(i.src)}</p>` : ""}</div></details>` : ""}
<details data-k="talk"${open("talk")}><summary>Talk it through</summary><div id="talk" ${d}><p class="dim about"></p><div role="log" aria-label="What was said"></div><div class="row starts"></div><form data-talk ${d}><label>Say something about this<textarea data-say rows="2" maxlength="4000"></textarea></label><button class="pill go">Send</button></form></div></details>
<details data-k="edit"${open("edit")}><summary>Edit</summary><div><label>Name<input data-f="title" ${d} value="${esc(i.title)}"></label><label>Note<textarea data-f="note" ${d} rows="3">${esc(i.note)}</textarea></label><label>Link<input data-f="link" ${d} type="url" value="${esc(i.link)}" placeholder="https://"></label>${ahead ? "" : scope + due}</div></details>
${
  i.hold
    ? ""
    : `<details data-k="move"${open("move")}><summary>Move it</summary><div><div class="row">${[
        ...DECKS[i.line].rooms,
        ...DECKS[i.line].ends,
      ]
        .filter((x) => !x.closed)
        .map(
          (x) =>
            `<button class="pill" data-do="go" ${d} data-to="${i.line}-${x.step}" aria-pressed="${x.step === i.step}">${x.name}</button>`,
        )
        .join(
          "",
        )}<button class="pill" data-do="go" ${d} data-to="later">Keep for later</button><button class="pill" data-do="go" ${d} data-to="no">Archive</button></div><label>Line<select data-f="line" ${d}>${DECKS.map((L, l) => `<option value="${l}"${l === i.line ? " selected" : ""}>${L.name}</option>`).join("")}</select></label></div></details>`
}`;
  }
  // Finished things on one line: what each one was, and how it went.
  const trophy = (i) =>
    `<div class="trophy"><button class="open" data-do="open" data-id="${esc(i.id)}"><span class="stand">${planetPic(i, 76)}</span><span><b>${esc(i.title)}</b>${i.note ? `<span>${esc(i.note)}</span>` : ""}${i.went ? `<q>${esc(i.went)}</q>` : "<em>Add how it went</em>"}</span></button>${web(i.link) ? `<a href="${esc(i.link)}" target="_blank" rel="noopener" aria-label="Open ${esc(i.title)}">Open it</a>` : ""}</div>`;
  function shelf(l) {
    const groups = DECKS[l].ends
      .map((e) => [e, items().filter((i) => live(i) && i.line === l && i.step === e.step)])
      .filter(([, x]) => x.length);
    return `${backTo()}<p class="where">${DECKS[l].name}</p>${groups.map(([e, x]) => `<h2>${e.name}</h2>${x.map(trophy).join("")}`).join("") || '<h2>Finished</h2><p class="dim">Nothing is here right now.</p>'}`;
  }
  function airlock() {
    const part = (name, hold) => {
      const x = items().filter((i) => i.hold === hold);
      return `<h3>${name}</h3>${x.map((i) => `<div class="item"><button class="open" data-do="open" data-id="${esc(i.id)}">${planetPic(i, 46)}<span>${esc(i.title)}${i.why && hold === "no" ? `<small>${esc(i.why)}</small>` : ""}</span></button><button class="pill" data-do="back" data-id="${esc(i.id)}" aria-label="Bring back ${esc(i.title)}">Bring it back</button></div>`).join("") || '<p class="dim">Nothing is here right now.</p>'}`;
    };
    return `${backTo()}<h2>Airlock</h2>${part("Kept for later", "later")}${part("Archived", "no")}`;
  }
  const KIND = { paper: "Paper", news: "News", call: "Call for writing", post: "Discussion", petition: "Petition" };
  const findRow = (f) => {
    const d = `data-id="${esc(f.id)}"`,
      facts = [f.source, f.closes ? "closes " + day(f.closes) : f.published ? day(f.published) : ""].filter(Boolean);
    return `<div class="find"><p class="dim">${KIND[f.kind]}. ${esc(facts.join(", "))}</p><h3><a href="${esc(web(f.url) ? f.url : "")}" target="_blank" rel="noopener noreferrer">${esc(f.title)}</a></h3>${f.summary ? `<p class="about">${esc(f.summary)}</p>` : ""}${f.matched.length || f.fit !== null ? `<p class="dim">${[f.fit !== null ? `Fit ${Math.round(f.fit * 100)}%` : "", f.matched.length ? `Matches ${esc(f.matched.join(", "))}` : ""].filter(Boolean).join(". ")}</p>` : ""}<div class="row"><button class="pill go" data-do="keep" ${d} aria-label="Keep ${esc(f.title)}">Keep it</button><button class="pill" data-do="skip" ${d} aria-label="Not for me: ${esc(f.title)}">Not for me</button></div></div>`;
  };
  // Two things to read and a question. Nothing to rate: you answer it when it makes you think of something.
  const reads = ({ near, far }) =>
    [near, far]
      .map(
        (r) =>
          `<div class="read"><p class="dim">${esc(r.source)}</p><h3><a href="${esc(web(r.url) ? r.url : "")}" target="_blank" rel="noopener noreferrer">${esc(r.title)}</a></h3><p class="about">${esc(r.about)}</p></div>`,
      )
      .join("");
  const sparkRow = (i) =>
    `<div class="spark"><p class="dim">Spark, ${esc(day(i.spark.day))}</p><h3 class="ask">${esc(i.title)}</h3>${reads(i.spark)}<div class="row"><button class="pill go" data-do="open" data-id="${esc(i.id)}" aria-label="Say what you think about: ${esc(i.title)}">${i.spark.said ? "Keep talking" : "Say what you think"}</button></div></div>`;
  const sparkPanel = (i) => {
    const d = `data-id="${esc(i.id)}"`;
    return `${backTo()}<p class="where">Spark, ${esc(day(i.spark.day))}</p><h2>${esc(i.title)}</h2>${reads(i.spark)}
<div id="talk" ${d}><div role="log" aria-label="What was said"></div><div class="row starts"></div><form data-talk ${d}><label>What does it make you think of?<textarea data-say rows="3" maxlength="4000"></textarea></label><button class="pill go">Send</button></form><p class="dim about"></p></div>`;
  };
  // The newest few. Older ones leave by themselves, unless you said something about them.
  const RECENT = 3;
  function inboxPanel() {
    const head = `${backTo()}<h2>Inbox</h2>`;
    if (!inbox) return `${head}<p class="dim">The Inbox didn’t load. Everything else still works.</p>`;
    const { finds, waiting, unsorted, left, checked, problems, topics } = inbox,
      more = waiting - finds.length,
      out = left.reduce((n, x) => n + x.n, 0),
      when = checked ? new Date(checked).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "";
    const all = sparks(),
      older = all.slice(RECENT).filter((i) => i.spark.said);
    return `${head}${sparking ? `<p class="dim" role="status" style="margin-top:12px">Today’s spark is being made. It takes a minute or so.</p>` : ""}${all.slice(0, RECENT).map(sparkRow).join("")}
${older.length ? `<details data-k="sparks"${ui.open === "sparks" ? " open" : ""}><summary>Earlier sparks you answered</summary><div>${older.map((i) => `<p><button class="link" data-do="open" data-id="${esc(i.id)}">${esc(i.title)}</button></p>`).join("")}</div></details>` : ""}
${all.length || sparking ? '<h2 class="finds">New finds</h2>' : ""}<p class="note">A mix of papers, news, discussions, petitions and calls for writing, best matches first. Keep one and it becomes a card.</p>
<div class="row" style="align-items:center;margin-top:12px"><button class="pill" data-do="check"${checking ? " disabled" : ""}>${checking ? "Checking…" : "Check now"}</button><span class="dim">${when ? "Last checked " + esc(when) : "Not checked yet"}</span></div>
${problems.map((p) => `<p class="dim" style="margin-top:8px">${esc(p)}</p>`).join("")}
${unsorted ? `<p class="dim" style="margin-top:8px">${unsorted} not read by the model yet. They are ranked by your topics until the next check.</p>` : ""}
<div style="margin-top:14px">${finds.map(findRow).join("") || '<p class="dim">Nothing is waiting here.</p>'}</div>
${more > 0 ? `<p class="dim" style="margin:14px 0">${more} more ranked lower. They move up as you answer these.</p>` : ""}
<details data-k="topics"${ui.open === "topics" ? " open" : ""}><summary>What to look for</summary><div><label>One word or phrase per line. Changes count from the next check.<textarea data-topics rows="10">${esc(topics.join("\n"))}</textarea></label></div></details>
${out ? `<details data-k="left"${ui.open === "left" ? " open" : ""}><summary>${out} left out this week</summary><div>${left.map((x) => `<p class="dim">${esc(x.rule)}: ${x.n}</p>`).join("")}</div></details>` : ""}`;
  }
  function listPanel() {
    if (ui.list === "in") return inboxPanel();
    if (ui.list === "no") return airlock();
    const [l, k] = ui.list.split("-").map(Number),
      r = roomOf(l, k);
    if (!r) return shelf(l);
    const x = items().filter((i) => live(i) && i.line === l && i.step === k);
    if (l === 3) x.sort((a, b) => rate(b) - rate(a));
    const n = x.length,
      at = r.level || 0,
      levels = `<div class="levels"><p class="dim">${r.ask ? "This decision stays yours." : "Who does the work here. It moves up only when you agree."}</p>${r.ask ? "" : `<div>${LEVELS.map((t, k) => `<span${k === at ? ' class="now" aria-current="true"' : ""}>${t}</span>`).join("")}</div>`}</div>`,
      head = `${backTo()}<p class="where${r.ask ? " you" : ""}">${DECKS[l].name}</p><h2>${r.name}</h2><p class="note">${r.does}</p>`;
    if (r.pool) return head + browser();
    return `${head}${r.ask && n ? `<p class="q">${(n > 1 && r.askAll) || r.ask}</p>` : ""}<div style="margin-top:14px">${x.map((i) => row(i, r)).join("") || (r.closed ? "" : '<p class="dim">Nothing is here right now.</p>')}</div>${r.keep && n < r.keep ? `<p class="dim" style="margin-top:12px">Room for ${r.keep - n}${n ? " more" : ""}.</p>` : ""}${l === 1 ? `<p class="dim" style="margin-top:12px">${items().filter((i) => live(i) && i.line === 1 && i.step < 3).length} of 3 builds active.</p>` : ""}${levels}`;
  }
  let drawn = "",
    // How far down the list you were when you opened a card from it.
    kept = { list: null, y: 0 };
  function draw() {
    if (!ready) return;
    const all = items(),
      i = ui.sel && get(ui.sel);
    if (ui.sel && !i) ui.sel = null;
    Station.sync(
      all.filter(onBoard).map((i) => ({
        id: i.id,
        line: i.line,
        step: i.step,
        title: i.title,
        due: i.due ? "Due " + day(i.due) : "",
        sub: i.line === 3 && rate(i) ? rate(i).toFixed(1) : "",
      })),
      {
        pool: all.filter(forming).length,
        gone: all.filter((i) => i.hold === "no").length,
        ends: DECKS.map((d, l) =>
          d.ends.map((e) => ({
            say: e.say,
            n: all.filter((i) => live(i) && i.line === l && i.step === e.step).length,
          })),
        ),
        where: (id) => {
          const q = get(id);
          return !q ? null : q.hold === "no" ? "no" : q.hold || hidden(q) ? "pool" : "out";
        },
      },
    );
    $("inbox").hidden = !inbox;
    if (inbox) $("inbox").textContent = inbox.waiting ? `Inbox (${Math.min(inbox.waiting, 20)})` : "Inbox";
    const w = waiting().length;
    $("next").hidden = false;
    $("next").disabled = !w;
    $("next").textContent = w ? `${w} waiting on you` : "Nothing waiting on you";
    $("keys").innerHTML =
      DECKS.map(
        (d, l) =>
          d.rooms
            .map(
              (r) =>
                `<button data-do="list" data-v="${l}-${r.step}">${d.name}, ${r.name}</button>` +
                all
                  .filter((i) => onBoard(i) && i.line === l && i.step === r.step)
                  .map(
                    (i) =>
                      `<button data-do="open" data-id="${esc(i.id)}">${esc(i.title)}${r.ask ? ", waiting on you" : ""}</button>`,
                  )
                  .join(""),
            )
            .join("") +
          (d.ends.length ? `<button data-do="list" data-v="${l}-${d.ends[0].step}">${d.name}, finished</button>` : ""),
      ).join("") + '<button data-do="list" data-v="no">Airlock</button>';
    const p = $("panel"),
      on = !!(ui.sel || ui.list),
      // A hidden idea has no planet to fly to, so its card opens in the Forming room.
      room =
        (ui.list && /-/.test(ui.list) && roomOf(...ui.list.split("-").map(Number))) ||
        (ui.sel && forming(i) && roomOf(0, 0)),
      planet = ui.sel && onBoard(i);
    Station.look(planet ? { id: ui.sel } : room ? { room } : null);
    p.classList.toggle("solid", on && !planet && !room);
    p.classList.toggle("browse", !ui.sel && !!room && !!room.pool);
    p.classList.toggle("on", on);
    p.inert = !on;
    const a = document.activeElement,
      here = ui.sel || ui.list,
      listed = !ui.sel && ui.list;
    if (drawn && drawn === ui.list) kept = { list: drawn, y: p.scrollTop };
    if (on && a && a.dataset.b === "q" && p.contains(a) && drawn === here) fillIdeas();
    else if (
      on &&
      !(a && p.contains(a) && ((a.dataset.f && a.dataset.id === ui.sel) || ((a.dataset.topics !== undefined || a.dataset.say !== undefined) && drawn === here)))
    ) {
      const y = drawn === here ? p.scrollTop : listed && kept.list === listed ? kept.y : 0;
      p.innerHTML = `<div>${ui.sel ? (i.spark ? sparkPanel(i) : cardPanel(i)) : listPanel()}</div>`;
      if ($("found")) fillIdeas();
      fillTalk();
      p.scrollTop = y;
    }
    if (!on) kept = { list: null, y: 0 };
    if (on) drawn = ui.sel || ui.list;
    else drawn = "";
  }
  const close = () => {
    document.activeElement?.blur?.();
    // From a card opened in a list, go back to the list first.
    if (!ui.sel) ui.list = null;
    ui.sel = null;
    ui.open = null;
    draw();
  };
  const look = (o) => {
    document.activeElement?.blur?.();
    Object.assign(ui, { sel: null, open: null }, o);
    draw();
    // A spark's conversation is already open.
    if (ui.sel && get(ui.sel)?.spark) loadTalk(ui.sel);
  };
  Station.on.card = (id) => look({ sel: id, list: null });
  Station.on.room = (l, k) => look({ list: l + "-" + k });
  Station.on.lock = () => look({ list: "no" });
  Station.on.dock = (l) => look({ list: l + "-4" });
  Station.on.none = () => {
    if (ui.sel || ui.list) {
      ui.list = null;
      close();
    }
  };
  Station.on.drop = (id, r) => go(id, r === "no" ? "no" : [r.l, r.step]);
  const DO = {
    clear: () => {
      Object.assign(ui.browse, { q: "", sector: "", min: "" });
      draw();
    },
    open: (b) => look({ sel: b.dataset.id }),
    list: (b) => look({ list: b.dataset.v }),
    close,
    keep: (b) => {
      const f = inbox.finds.find((x) => x.id === b.dataset.id);
      if (f) answer(f.id, "kept", `Added to ${f.kind === "call" ? "Notes and calls" : "Forming"}.`);
    },
    skip: (b) => answer(b.dataset.id, "no", "It won’t come back."),
    check: async () => {
      if (checking) return;
      checking = true;
      draw();
      await tryInbox("", "POST");
      checking = false;
      if (!stop.signal.aborted) draw();
    },
    start: (b) => saySomething(b.dataset.id, b.textContent),
    version: (b) => takeOffer(b.dataset.id, b.dataset.m, b.dataset.used === "new" ? "new" : !!b.dataset.used),
    follow: (b) => {
      const i = get(b.dataset.id),
        to = i.line === 1 ? 0 : i.line,
        step = first(to);
      const id = add({ title: "After " + i.title, note: i.went, line: to, step }, `Added to ${stepOf(to, step).name}.`);
      look({ sel: id, list: null, open: "edit" });
    },
    plus: () => {
      if ($("add").classList.toggle("on")) $("new").focus();
    },
    next: () => {
      const w = waiting();
      if (!w.length) return;
      const n = w[(w.findIndex((i) => i.id === ui.sel) + 1) % w.length];
      look({ sel: n.id, list: null });
    },
    go: (b) => {
      const t = b.dataset.to;
      go(b.dataset.id, /-/.test(t) ? t.split("-").map(Number) : t);
    },
    back: (b) => {
      const i = get(b.dataset.id);
      change(i.id, { hold: "" }, i.title + " is back.");
    },
    undo: () => {
      if (!last) return;
      const { id, back, find } = last;
      last = null;
      $("toast").hidden = true;
      if (find) return answer(find, null);
      if (back) {
        cards.set(id, { ...cards.get(id), ...back });
        send(id, "PATCH", back);
      } else {
        cards.delete(id);
        if (ui.sel === id) ui.sel = null;
        send(id, "DELETE");
      }
      draw();
    },
  };
  document.addEventListener(
    "click",
    (e) => {
      const b = e.target.closest("[data-do]");
      if (b && ready) DO[b.dataset.do](b);
    },
    listen,
  );
  document.addEventListener(
    "keydown",
    (e) => {
      // Enter sends, and Shift and Enter starts a new line. Not while an accent or a character is being composed.
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing && e.target.dataset?.say !== undefined) {
        e.preventDefault();
        return e.target.form.requestSubmit();
      }
      if (e.key === "Escape" && (ui.sel || ui.list)) close();
    },
    listen,
  );
  document.addEventListener(
    "toggle",
    (e) => {
      const k = e.target.dataset?.k;
      if (!k) return;
      if (e.target.open) {
        ui.open = k;
        if (k === "talk" && ui.sel) loadTalk(ui.sel);
        for (const o of $("panel").querySelectorAll("details[open]")) if (o !== e.target) o.open = false;
      } else if (ui.open === k && e.target.isConnected) ui.open = null;
    },
    capture,
  );
  document.addEventListener(
    "input",
    (e) => {
      if (e.target.dataset.say !== undefined) return void drafts.set(ui.sel, e.target.value);
      if (e.target.dataset.b !== "q") return;
      ui.browse.q = e.target.value;
      fillIdeas();
    },
    listen,
  );
  document.addEventListener(
    "change",
    (e) => {
      const { f, id, b, topics } = e.target.dataset;
      if (topics !== undefined) {
        const lines = e.target.value.split("\n").filter((x) => x.trim());
        tryInbox("", "PUT", { topics: lines }).then((ok) => ok && tell("Saved. The Inbox is ranked again."));
        return;
      }
      if (b) {
        ui.browse[b] = e.target.value;
        return fillIdeas();
      }
      if (!f) return;
      const v = e.target.value.trim(),
        i = get(id);
      if (f === "line") return go(id, [+v, first(+v)]);
      if (f === "title" && !v) {
        e.target.value = i.title;
        return;
      }
      if (v === (i[f] || "")) return;
      change(id, { [f]: v }, f === "title" ? "Renamed." : "Change kept.");
    },
    listen,
  );
  $("panel").addEventListener(
    "submit",
    (e) => {
      if (e.target.dataset.talk === undefined) return;
      e.preventDefault();
      if (!e.target.querySelector("button").disabled) saySomething(e.target.dataset.id, e.target.querySelector("textarea").value);
    },
    listen,
  );
  $("add").addEventListener(
    "submit",
    (e) => {
      e.preventDefault();
      const t = $("new").value.trim();
      if (!t || !ready) return;
      const twin = items().find((i) => key(i.title) === key(t) || (i.link && key(i.link) === key(t)));
      $("new").value = "";
      $("add").classList.remove("on");
      ui.list = null;
      if (twin) {
        ui.sel = twin.id;
        last = null;
        draw();
        tell("You already have this one.");
        return;
      }
      const url = /^https?:\/\/\S+$/.test(t),
        line = +$("to").value,
        step = first(line);
      ui.sel = null;
      add(
        { title: (url ? key(t) : t).slice(0, 300), link: url ? t : "", line, step },
        `Added to ${stepOf(line, step).name}.`,
      );
      draw();
    },
    listen,
  );
  const toast = new MutationObserver(() => {
    clearTimeout(DO.t);
    DO.t = setTimeout(() => {
      $("toast").hidden = true;
    }, 9000);
  });
  toast.observe($("toast").firstElementChild, { childList: true, characterData: true, subtree: true });
  const fit = () => {
    const on = $("add").classList.contains("on");
    if (on) $("add").classList.remove("on");
    Station.size($("top").offsetHeight);
    if (on) $("add").classList.add("on");
  };
  let w = 0,
    h = 0;
  const resized = () => {
    if (innerWidth === w && innerHeight === h) return;
    w = innerWidth;
    h = innerHeight;
    fit();
  };
  addEventListener("resize", resized, listen);
  resized();
  Station.start();
  document.fonts.ready.then(() => stop.signal.aborted || fit());
  load();
  loadInbox();
  return () => {
    stop.abort();
    toast.disconnect();
    clearTimeout(DO.t);
    Station.stop();
    // The page may stay in the document after you leave or sign out, so take the cards off it.
    for (const el of [$("panel"), $("keys")]) el.innerHTML = "";
    $("panel").className = "";
    $("toast").hidden = true;
    $("toast").firstElementChild.textContent = "";
  };
}
