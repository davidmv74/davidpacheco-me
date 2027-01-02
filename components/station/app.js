import { planetPic, robotPic, createStation } from "./station";
import { DECKS, LEVELS, roomOf, stepOf } from "./rooms";

// The cards: loading, saving, undo, the panel you get when you zoom in, and the Ideas view.
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const FACTS = ["New", "Useful", "Interest", "Learning", "Story", "Asked for"];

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
  // sel is the card you're looking at, list is a room ("1-2"), a finished shelf ("1-4") or the archive ("no").
  const ui = { view: "board", sel: null, list: null, filter: null, q: "" };
  const items = () => [...cards.values()];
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
    ready = true;
    status("Saved");
    draw();
  }
  // Changes made on another device show up when you come back to this one.
  document.addEventListener(
    "visibilitychange",
    () => {
      if (!document.hidden && !pending) load();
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

  const FILTERS = {
    board: ["On the station", (i) => onBoard(i) && i.line < 2],
    later: ["Later", (i) => i.hold === "later"],
    no: ["Archived", (i) => i.hold === "no"],
    forming: ["Forming, hidden", (i) => live(i) && hidden(i)],
  };
  const pool = () => items().filter((i) => i.line === 0 || i.n);
  const ideaRow = (i) => {
    const f = FILTERS.forming[1](i),
      h = i.hold;
    return `<div class="idea"><span class="n">${i.scores ? score(i).toFixed(1) : ""}</span><button class="open" data-do="open" data-id="${esc(i.id)}"><b>${esc(i.title)}</b><span>${esc(i.note)}</span></button><div class="row">${f ? `<button class="pill" data-do="go" data-id="${esc(i.id)}" data-to="0-2">Start it</button>` : ""}${h ? `<button class="pill" data-do="back" data-id="${esc(i.id)}">Bring it back</button>` : ""}${!f && !h ? `<span class="dim">${esc(where(i))}</span>` : ""}</div></div>`;
  };
  function ideaList() {
    const q = ui.q.trim().toLowerCase(),
      all = pool();
    let hits = q
      ? all.filter((i) => (i.title + " " + i.note + " " + (i.part || "") + " " + (i.n || "")).toLowerCase().includes(q))
      : ui.filter
        ? all.filter(FILTERS[ui.filter][1])
        : null;
    if (!hits) {
      const seen = all.filter(FILTERS.board[1]),
        hid = all.filter(FILTERS.forming[1]).length;
      return (
        `<div class="stars">${seen.map((i) => `<button class="star" data-do="open" data-id="${esc(i.id)}">${planetPic(i, Math.round(34 + score(i) * 6))}<span>${esc(i.title)}<small>${esc(where(i).replace(/^[^,]+, /, "")).replace(/^./, (c) => c.toUpperCase())}</small></span></button>`).join("")}</div>` +
        `<div class="empty">${robotPic(96, { item: "spark" })}<div><h2>${hid} ideas are still forming</h2><p>A judge will decide which ones move forward. It starts in milestone 5, so until then they stay hidden. If you like one now, open the list and start it yourself.</p><button class="pill go" data-do="ideas" data-v="forming">Open the hidden list</button></div></div>`
      );
    }
    hits.sort((a, b) => score(b) - score(a));
    if (!hits.length)
      return `<p style="padding:32px 0" class="dim">${q ? "No idea uses those words." : "Nothing here yet."}</p>`;
    if (q) return hits.map(ideaRow).join("");
    const by = new Map();
    for (const i of hits) {
      const s = i.sector || "Added by you";
      by.set(s, [...(by.get(s) || []), i]);
    }
    return [...by]
      .map(
        ([s, x]) =>
          `<section class="sector"><h2>${esc(s)}<small>${x.length}</small></h2>${x.map(ideaRow).join("")}</section>`,
      )
      .join("");
  }
  const chips = () =>
    Object.entries(FILTERS)
      .map(
        ([k, [name, f]]) =>
          `<button data-do="ideas" data-v="${k}" aria-pressed="${ui.filter === k && !ui.q}">${name}<span>${pool().filter(f).length}</span></button>`,
      )
      .join("");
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
    `<button class="link" data-do="close">${ui.view === "board" ? "Back to the station" : ui.view === "ideas" ? "Back to the ideas" : "Back to the lessons"}</button>`;
  const web = (u) => /^https?:\/\//.test(u || "");
  const row = (i, r) =>
    `<div class="item"><button class="open" data-do="open" data-id="${esc(i.id)}">${planetPic(i, 46)}<span>${esc(i.title)}${i.line === 3 && r ? `<small>${rate(i) ? rate(i).toFixed(1) + " out of 5" : "Not scored yet"}</small>` : i.due ? `<small>Due ${esc(day(i.due))}</small>` : ""}</span></button>${r && r.ask ? `<button class="pill yes" data-do="go" data-id="${esc(i.id)}" data-to="${r.yes[1].join("-")}" aria-label="${esc(r.yes[0] + ", " + i.title)}">${r.yes[0]}</button>` : ""}</div>`;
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
<p class="where${r && r.ask ? " you" : ""}">${i.n ? "Idea " + i.n + ". " : ""}${esc(where(i))}${i.due && !ahead ? ", due " + esc(day(i.due)) : ""}</p><h2>${esc(i.title)}</h2>${i.note ? `<p class="note">${esc(i.note)}</p>` : ""}
${tryIt ? (web(i.link) ? `<a class="pill go" href="${esc(i.link)}" target="_blank" rel="noopener" style="display:inline-block;margin-top:16px;text-decoration:none">Open it and try it</a>` : '<p class="dim" style="margin-top:10px">Add its link under Edit and a button to open it appears here.</p>') : web(i.link) ? `<a href="${esc(i.link)}" target="_blank" rel="noopener" style="display:inline-flex;align-items:center;min-height:44px">Open the link</a>` : ""}
${tryIt || (i.line === 1 && i.fix) ? `<label>${tryIt ? "What’s not right?" : "To fix"}<textarea data-f="fix" ${d} rows="3" placeholder="One thing per line">${esc(i.fix)}</textarea></label>` : ""}${ahead ? scope + due : ""}
${i.hold ? `<div class="row big" style="margin-top:18px"><button class="pill go" data-do="back" ${d}>Bring it back</button></div>` : r && r.ask ? `<p class="q">${r.ask}</p><div class="row big">${btns(i)}</div>` : hidden(i) ? `<div class="row big" style="margin-top:18px"><button class="pill go" data-do="go" ${d} data-to="0-2">Start it</button></div>` : ""}
${!i.hold && !r ? `<label>How did it go?<textarea data-f="went" ${d} rows="3" placeholder="What worked, what didn’t, what people said">${esc(i.went)}</textarea></label><div class="row" style="margin-top:14px"><button class="pill" data-do="follow" ${d}>Start something new from this</button></div>` : ""}
${i.hold === "no" ? `<label>Why you set it aside<input data-f="why" ${d} value="${esc(i.why)}" placeholder="Optional"></label>` : ""}
${i.line === 3 ? `<details data-k="score"${open("score")}><summary>${rate(i) ? "Scored " + rate(i).toFixed(1) + " out of 5" : "Score it"}</summary><div><p class="dim">${rate(i) ? (rate(i) < 3.5 ? "Under 3.5, so it needs a better angle before you pick it." : "Good enough to pick from.") : "It counts once all five are filled in. The first two count double."}</p>${SHOW.map(([t], k) => `<label class="mark"><span>${t}</span><select data-f="s${k}" ${d}><option value="">–</option>${[0, 1, 2, 3, 4, 5].map((x) => `<option${marks(i)[k] === x ? " selected" : ""}>${x}</option>`).join("")}</select></label>`).join("")}</div></details>` : ""}
${i.n ? `<details data-k="facts"${open("facts")}><summary>Scored ${score(i).toFixed(1)} out of 5</summary><div><p class="dim">${i.n < 18 ? "From your doc, except “Asked for”" : "Claude’s first guess"}</p><div class="facts">${FACTS.map((f, k) => `<div>${f}<b>${i.scores[k]}</b></div>`).join("")}</div><p class="dim" style="margin-top:12px">${i.n < 18 ? "First test" : "Part worth borrowing"}</p><p>${esc(i.part)}</p>${i.src ? `<p class="dim" style="margin-top:10px">Sparked by ${esc(i.src)}</p>` : ""}</div></details>` : ""}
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
  function listPanel() {
    const no = ui.list === "no",
      [l, k] = ui.list.split("-").map(Number),
      r = no ? null : roomOf(l, k),
      ends = !no && !r;
    let x = items().filter((i) =>
      no ? i.hold === "no" : live(i) && i.line === l && (ends ? !roomOf(l, i.step) : i.step === k),
    );
    if (l === 3 && r) x.sort((a, b) => rate(b) - rate(a));
    const n = x.length,
      back = backTo(),
      at = r ? r.level || 0 : 0,
      levels = r
        ? `<div class="levels"><p class="dim">${r.ask ? "This decision stays yours." : "Who does the work here. It moves up only when you agree."}</p>${r.ask ? "" : `<div>${LEVELS.map((t, k) => `<span${k === at ? ' class="now" aria-current="true"' : ""}>${t}</span>`).join("")}</div>`}</div>`
        : "";
    if (r && r.pool)
      return `${back}<p class="where">${DECKS[l].name}</p><h2>${r.name}</h2><p class="note">${r.does}</p><div class="row big" style="margin-top:18px"><button class="pill go" data-do="ideas" data-v="forming">See ${items().filter(FILTERS.forming[1]).length} hidden ideas</button></div>${levels}`;
    return `${back}<p class="where${r && r.ask ? " you" : ""}">${no ? "Airlock" : DECKS[l].name}</p><h2>${no ? "Archived" : ends ? "Finished" : r.name}</h2>${r ? `<p class="note">${r.does}</p>` : ""}${r && r.ask && n ? `<p class="q">${(n > 1 && r.askAll) || r.ask}</p>` : ""}<div style="margin-top:14px">${x.map((i) => row(i, r)).join("") || (r && r.closed ? "" : '<p class="dim">Nothing is here right now.</p>')}</div>${r && r.keep && n < r.keep ? `<p class="dim" style="margin-top:12px">Room for ${r.keep - n}${n ? " more" : ""}.</p>` : ""}${l === 1 && r ? `<p class="dim" style="margin-top:12px">${items().filter((i) => live(i) && i.line === 1 && i.step < 3).length} of 3 builds active.</p>` : ""}${levels}`;
  }
  // Lessons: everything you've written about what went wrong or right, in one place, so every room can use it.
  const KINDS = [
    ["went", "How it went"],
    ["fix", "What needed fixing"],
    ["why", "Why you set it aside"],
  ];
  function lessons() {
    const all = items(),
      part = KINDS.map(([f, t]) => [
        t,
        f,
        all.filter((i) => i[f] && (f !== "why" || i.hold === "no")).sort((a, b) => (b.at || 0) - (a.at || 0)),
      ]).filter((x) => x[2].length),
      out = all.filter((i) => live(i) && !i.went && !hidden(i) && !roomOf(i.line, i.step));
    return `<h2 class="big-h">What you’ve learned</h2><p class="note">Your fixes, your reasons for setting things aside, and how finished things went. When agents start, they all read this list first.</p>${part.map(([t, f, x]) => `<section class="sector"><h2>${t}</h2>${x.map((i) => `<div class="idea"><button class="open" data-do="open" data-id="${esc(i.id)}"><b>${esc(i[f])}</b><span>${esc(i.title)}</span></button></div>`).join("")}</section>`).join("")}${out.length ? `<section class="sector"><h2>Finished, and nothing written yet</h2>${out.map((i) => `<div class="idea"><button class="open" data-do="open" data-id="${esc(i.id)}"><b>${esc(i.title)}</b><span>${esc(stepName(i))}</span></button><button class="pill" data-do="open" data-id="${esc(i.id)}" aria-label="How did ${esc(i.title)} go?">How did it go?</button></div>`).join("")}</section>` : ""}`;
  }
  let shown = "",
    drawn = "";
  function draw() {
    if (!ready) return;
    const board = ui.view === "board",
      all = items(),
      i = ui.sel && get(ui.sel);
    if (ui.sel && !i) ui.sel = null;
    for (const b of document.querySelectorAll("nav [data-do=view]"))
      if (b.dataset.v === ui.view) b.setAttribute("aria-current", "page");
      else b.removeAttribute("aria-current");
    Station.visible(true);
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
        pool: all.filter(FILTERS.forming[1]).length,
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
    Station.visible(board);
    $("sky").style.visibility = board ? "" : "hidden";
    $("ideas").hidden = board;
    const w = waiting().length;
    $("next").hidden = false;
    $("next").disabled = !w;
    $("next").textContent = w ? `${w} waiting on you` : "Nothing waiting on you";
    if (ui.view === "lessons") $("ideas").firstElementChild.innerHTML = lessons();
    else if (!board) {
      const main = $("ideas").firstElementChild;
      if (shown !== "ideas") {
        main.innerHTML =
          '<div class="chips" id="chips"></div><input class="find" id="find" type="search" aria-label="Search your ideas" placeholder="Search every idea, hidden ones too"><div id="list"></div>';
        $("find").value = ui.q;
      }
      $("chips").innerHTML = chips();
      $("list").innerHTML = ideaList();
    }
    shown = ui.view;
    $("keys").innerHTML = !board
      ? ""
      : DECKS.map((d, l) =>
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
            .join(""),
        ).join("") + '<button data-do="list" data-v="no">Archived</button>';
    const p = $("panel"),
      on = !!(ui.sel || ui.list),
      room = !ui.sel && ui.list && ui.list !== "no" && roomOf(...ui.list.split("-").map(Number)),
      zoom = board && (ui.sel ? onBoard(i) : room);
    Station.look(!board ? null : ui.sel && zoom ? { id: ui.sel } : room ? { room } : null);
    p.classList.toggle("solid", on && !zoom);
    p.classList.toggle("on", on);
    p.inert = !on;
    const a = document.activeElement,
      same = drawn === (ui.sel || ui.list);
    if (on && !(a && a.dataset.f && p.contains(a) && a.dataset.id === ui.sel)) {
      const y = same ? p.scrollTop : 0;
      p.innerHTML = `<div>${ui.sel ? cardPanel(i) : listPanel()}</div>`;
      p.scrollTop = y;
    }
    if (on) drawn = ui.sel || ui.list;
    else drawn = "";
  }
  const close = () => {
    document.activeElement?.blur?.();
    // From a card opened inside a room, go back to the room first.
    if (!ui.sel || !ui.list || /^no$|-[45]$/.test(ui.list)) ui.list = null;
    ui.sel = null;
    ui.open = null;
    draw();
  };
  const look = (o) => {
    document.activeElement?.blur?.();
    Object.assign(ui, { sel: null, open: null }, o);
    draw();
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
    view: (b) => {
      Object.assign(ui, { view: b.dataset.v, filter: null, q: "", sel: null, list: null });
      shown = "";
      draw();
    },
    ideas: (b) => {
      const same = ui.view === "ideas" && ui.filter === b.dataset.v && !ui.q;
      Object.assign(ui, { view: "ideas", filter: same ? null : b.dataset.v, q: "", sel: null, list: null });
      shown = "";
      draw();
      $("ideas").scrollTop = 0;
    },
    open: (b) => look({ sel: b.dataset.id }),
    list: (b) => look({ list: b.dataset.v }),
    close,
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
      if (ui.view !== "board") ui.view = "board";
      look({ sel: n.id, list: null });
    },
    go: (b) => {
      const t = b.dataset.to;
      go(b.dataset.id, /-/.test(t) ? t.split("-").map(Number) : t);
    },
    back: (b) => {
      const i = get(b.dataset.id);
      ui.list = null;
      change(i.id, { hold: "" }, i.title + " is back.");
    },
    undo: () => {
      if (!last) return;
      const { id, back } = last;
      last = null;
      $("toast").hidden = true;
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
        for (const o of $("panel").querySelectorAll("details[open]")) if (o !== e.target) o.open = false;
      } else if (ui.open === k && e.target.isConnected) ui.open = null;
    },
    capture,
  );
  document.addEventListener(
    "input",
    (e) => {
      if (e.target.id === "find") {
        ui.q = e.target.value;
        $("chips").innerHTML = chips();
        $("list").innerHTML = ideaList();
      }
    },
    listen,
  );
  document.addEventListener(
    "change",
    (e) => {
      const { f, id } = e.target.dataset;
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
  return () => {
    stop.abort();
    toast.disconnect();
    clearTimeout(DO.t);
    Station.stop();
    // The page may stay in the document after you leave or sign out, so take the cards off it.
    for (const el of [$("panel"), $("keys"), $("ideas").firstElementChild]) el.innerHTML = "";
    $("panel").className = "";
    $("toast").hidden = true;
    $("toast").firstElementChild.textContent = "";
  };
}
