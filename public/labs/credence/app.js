// The Credence page: claims, layers, grants, preview, inbox, receipts, wrapping and demo
// controls. The page's buttons and the assistant's site actions call the same methods on
// App.page, so both follow one set of rules (the Credence core).
import { openCredence, readConfig } from "./store.js";
import { STORAGE_KEY, money, plainClaim } from "./core/credence.js";
import { QUESTIONS, parseFacts, parseMemory, UNANSWERED_ASK } from "./setup-chat.js";
import { LEVELS, defaultLevel, loadTaxonomy, searchSegments, segmentClaim } from "./taxonomy.js";
import { REASONS, SENSITIVITY_RANK, retentionText } from "./core/policy.js";
import { verifyLog } from "./core/receipts.js";
import { TrustGate, trustVerdict } from "./core/trust.js";
import { modelSafeOverview, modelSafePreview } from "./core/model_view.js";

const $ = sel => document.querySelector(sel);

/**
 * Make an element with text and a class.
 *
 * :param tag: Tag name.
 * :param text: Text content.
 * :param cls: Class name.
 * :return: The element.
 */
function el(tag, text = "", cls = "") {
  const node = document.createElement(tag);
  if (text !== "" && text !== null && text !== undefined) node.textContent = String(text);
  if (cls) node.className = cls;
  return node;
}

/**
 * Make a button that calls a handler.
 *
 * :param text: The label.
 * :param handler: Click handler.
 * :param cls: Class name.
 * :return: The button.
 */
function button(text, handler, cls = "") {
  const b = el("button", text, cls);
  b.type = "button";
  b.addEventListener("click", handler);
  return b;
}

/**
 * The page object. One instance, created at startup and exported as App.page.
 */
export class App {
  static page = null;

  constructor(credence, config) {
    this.credence = credence;
    this.config = config;
    this.snap = null;
    this.wrapState = null;
  }

  // ------------------------------------------------------------- operations

  /**
   * A summary for the assistant. Sealed claim values are hidden here, so even the user's
   * own LLM provider never sees them.
   *
   * :return: A promise of the overview.
   */
  async getOverview() {
    const snap = await this.credence.snapshot();
    this.snap = snap;
    const check = await verifyLog(snap.receipts, snap.public_key);
    const sites = [...Object.values(this.config.merchants).map(m => ({ label: m.label, origin: m.origin, page: m.page })), ...Object.values(this.config.partners || {}).map(p => ({ label: p.label, origin: p.origin, page: p.page, partner: true }))];
    return modelSafeOverview(snap, o => this.label(o), check.ok, sites);
  }

  /**
   * Preview a site's view for a purpose (no receipt), as the assistant may see it: the
   * same answer the site would get, so sealed claims stay invisible.
   *
   * :param origin: The site origin.
   * :param purpose: The purpose.
   * :return: A promise of the decisions.
   */
  async preview(origin, purpose) {
    return modelSafePreview(await this.credence.preview(origin, purpose), o => this.label(o));
  }

  async setTravel(active) { const r = await this.credence.setTravelLayer(active); await this.render(); return r; }
  async revokeGrant(origin) { const r = await this.credence.revokeGrant(origin); await this.render(); return r; }
  async saveGrant(fields) { const r = await this.credence.saveGrant(fields); await this.render(); return r; }
  async resolveInbox(id, choice, value) {
    const r = id === "decay-batch" ? await this.credence.reconfirm((this.snap.inbox.find(i => i.id === id)?.claims || []).map(c => c.id)) : await this.credence.resolveFlag(id, choice, value);
    await this.render();
    return r;
  }
  async upsertClaim(claim) { const r = await this.credence.upsertClaim(claim); await this.render(); return r; }
  async deleteClaim(id) { const r = await this.credence.deleteClaim(id); await this.render(); return r; }
  async verify() { return this.credence.verify(); }
  async setPaused(paused) { const r = await this.credence.setPaused(paused); await this.render(); return r; }
  async addLever(rule) { const r = await this.credence.addLever(rule); await this.render(); return r; }
  async removeLever(id) { const r = await this.credence.removeLever(id); await this.render(); return r; }
  async willDisclosure(fields) { const r = await this.credence.willDisclosure(fields); await this.render(); return r; }
  async shareWithPartner(origin, purpose) { const r = await this.credence.shareWithPartner(origin, purpose); await this.render(); return r; }

  /**
   * Check a partner's dishes against the user's dietary claims, sealed ones included,
   * under that partner's name in the receipts. Each dish needs a tag for diet checks, so
   * untagged dishes get their diet label from the ingredients only when the partner gave
   * one.
   *
   * :param origin: The partner origin.
   * :param items: [{id, ingredients, tags}].
   * :return: A promise of {ok, results}.
   */
  async checkDishes(origin, items) {
    const r = await this.credence.checkItemsForPeer(origin || "https://unknown.example", items);
    await this.render();
    return r;
  }


  /**
   * Fetch a plain page and run the trust verdict on it, receipted.
   *
   * :param address: The page address.
   * :return: A promise of {ok, verdict} or {ok: false, reason}.
   */
  async checkWrap(address) {
    let url;
    try { url = new URL(address); } catch { return { ok: false, reason: "Enter a full page address, starting with https://." }; }
    let html;
    try {
      const response = await fetch(url.href, { credentials: "omit", cache: "no-store" });
      if (!response.ok) return { ok: false, reason: `The page answered ${response.status}.` };
      html = await response.text();
    } catch (error) {
      return { ok: false, reason: `Could not read the page (${error.message}). The shop must allow cross-site reads (CORS) for Credence to wrap it.` };
    }
    const verdict = await trustVerdict(html, url.href);
    await this.credence.recordVerdict(verdict);
    await this.render();
    return { ok: true, verdict };
  }

  async approveWrap(verdict) { const r = await this.credence.approveWrap(verdict); await this.render(); return r; }

  /**
   * Order from a wrapped shop through its grant.
   *
   * :param origin: The wrapped shop's origin.
   * :param id: The product id.
   * :return: A promise of the authorization result.
   */
  async orderWrapped(origin, id) {
    const view = this.snap.wrapped[origin]?.view.find(p => String(p.id) === String(id));
    if (!view) return { ok: false, reason: "No such product in the wrapped shop." };
    if (!view.pass) return { ok: false, reason: "That product does not meet your constraints." };
    const r = await this.credence.authorizeForPeer(origin, { items: [{ id, quantity: 1 }] });
    await this.render();
    return r;
  }

  /**
   * Check a grant revocation without changing anything (for the confirmation dialog).
   *
   * :param origin: The grantee origin.
   * :return: {ok, grant} or {ok: false, reason}.
   */
  checkRevoke(origin) {
    const grant = this.snap?.grants.find(g => g.grantee_origin === origin);
    if (!grant) return { ok: false, reason: "No grant for that site." };
    if (grant.status === "revoked") return { ok: false, reason: "That grant is already revoked." };
    return { ok: true, grant };
  }

  label(origin) {
    if (!origin || origin === "self") return "You";
    const m = [...Object.values(this.config.merchants), ...Object.values(this.config.partners || {})].find(x => x.origin === origin);
    if (m) return m.label;
    const w = this.snap?.wrapped?.[origin];
    if (w) return w.label;
    try { return new URL(origin).host; } catch { return origin; }
  }

  // ------------------------------------------------------------- rendering

  async render() {
    this.snap = await this.credence.snapshot();
    await this.renderSharing();
    this.renderKnows();
    this.renderPartners();
    this.renderActivity();
    this.renderClaims();
    this.renderTravel();
    this.renderGrants();
    this.renderTree();
    this.renderLevers();
    this.renderInbox();
    this.renderReceipts();
    this.renderClock();
    $("#key-fingerprint").textContent = this.snap.fingerprint;
    const sealed = this.snap.claims.filter(c => !c.derived && c.sensitivity === "sealed").length;
    const live = this.snap.grants.filter(g => !g.problem).length;
    const example = this.isExample();
    const facts = this.snap.claims.filter(c => !c.derived).length;
    $("#app-status").textContent = this.snap.levers.paused
      ? "Sharing is paused. No agent gets anything until you resume."
      : example ? `Example: Sam is fictional. Credence holds ${facts} facts about Sam; ${sealed} never leave this browser.`
      : facts ? `Your Credence holds ${facts} fact${facts > 1 ? "s" : ""}, stored only in this browser. ${sealed} of them never leave it.`
      : "Your Credence is empty. It fills in as you use agents, or import what your AI assistant knows.";
    $("#persona-name").textContent = example ? "Sam" : "you";
    $("#example-bar").hidden = !example;
    $("#see-example").hidden = example;
    $("#tile-facts").textContent = String(this.snap.claims.filter(c => !c.derived).length);
    $("#tile-agents").textContent = String(this.snap.levers.paused ? 0 : (this.agents || []).filter(a => !a.off).length);
    $("#tile-home").textContent = String(sealed);
    $("#tile-receipts").textContent = String(this.snap.receipts.length);
  }

  // ------------------------------------------------------------- your own Credence

  /**
   * Whether the store holds the example persona rather than the visitor's own facts.
   *
   * :return: True for the example.
   */
  isExample() {
    const p = this.snap?.persona || {};
    return p.example === true || (p.example === undefined && p.display_name === "Sam");
  }

  /**
   * Switch between the visitor's own Credence and the Sam example, keeping the visitor's
   * own store aside (in this browser) while the example is open.
   *
   * :param example: True to open the example, false to go back.
   */
  async showExample(example) {
    const MINE = "credence.mine.v1";
    if (example && !this.isExample()) {
      localStorage.setItem(MINE, localStorage.getItem(STORAGE_KEY) || "");
      await this.credence.reset(true);
    } else if (!example && this.isExample()) {
      const mine = localStorage.getItem(MINE);
      if (mine) localStorage.setItem(STORAGE_KEY, mine);
      else await this.credence.reset(false);
      localStorage.removeItem(MINE);
    }
    this.selected = null;
    this.chatLog = [];
    this.chatStep = null;
    await this.render();
  }

  /**
   * The conversation beside the map. Credence learns as you use agents, so it opens by
   * offering the fastest starts (import what your AI assistant knows, or skip) rather than
   * a questionnaire. Questions agents asked that Credence couldn't answer come back here.
   *
   * :return: The element.
   */
  renderChat() {
    this.chatLog ||= [];
    this.chatAnswered ||= new Set();
    this.picked ||= new Set();
    if (this.importOpen) return this.renderImport();
    const facts = this.snap.claims.filter(c => !c.derived);
    const ids = new Set(facts.map(c => c.id));
    if (!this.chatLog.length) {
      this.chatLog.push(facts.length
        ? { from: "credence", text: `Credence holds ${facts.length} fact${facts.length > 1 ? "s" : ""} for you. Tell me anything else, or import what your AI assistant knows.` }
        : { from: "credence", text: "Credence learns as you use AI agents: each time one asks, you decide what it gets, and what you buy can become a fact you approve. You don't have to fill anything in. To start faster, bring what your AI assistant already knows about you.", q: "start" });
    }
    // Questions agents actually asked that Credence had no answer to, most asked first.
    const gaps = Object.entries(this.snap.unanswered || {})
      .filter(([id, u]) => !u.dismissed && UNANSWERED_ASK[id] && !ids.has(id) && !(id === "location.current" && ids.has("location.home")) && !this.chatLog.some(m => m.gap === id))
      .sort((a, b) => b[1].count - a[1].count);
    if (gaps.length && this.chatLog.at(-1)?.from !== "credence-gap") {
      const [id, u] = gaps[0];
      this.chatLog.push({ from: "credence", gap: id, text: `${u.agents.join(" and ")} asked for ${UNANSWERED_ASK[id].what} ${u.count === 1 ? "once" : `${u.count} times`}, and Credence had nothing to give. Want to tell me?` });
    }
    let current = this.chatLog.at(-1);
    let q = null;
    if (this.chatMode === "questions" && !current.gap) {
      q = QUESTIONS.find(x => !this.chatAnswered.has(x.id) && !x.has(ids));
      if (q && current.q !== q.id) { this.chatLog.push({ from: "credence", text: q.ask, q: q.id }); current = this.chatLog.at(-1); }
      if (!q) {
        this.chatMode = null;
        this.chatLog.push({ from: "credence", text: `Done: ${facts.length} fact${facts.length === 1 ? "" : "s"}. The lines on the map show which agents could get each one. Tell me anything else below.` });
        current = this.chatLog.at(-1);
      }
    }
    if (current.gap) {
      const gap = UNANSWERED_ASK[current.gap];
      q = gap.question ? { ...QUESTIONS.find(x => x.id === gap.question), gap: current.gap } : { id: current.gap, gap: current.gap, chips: ["Not now"], placeholder: gap.placeholder, pick: a => (a === "Not now" ? [] : [this.gapClaim(gap, a)]) };
      if (!q.chips.includes("Not now")) q.chips = [...q.chips.filter(c => c !== "Skip"), "Not now"];
    }
    const root = el("div", "", "chat");
    root.append(el("p", "Your Credence", "kicker"));
    const log = el("ol", "", "chat-log");
    log.setAttribute("aria-live", "polite");
    for (const m of this.chatLog) {
      const li = el("li", "", `msg msg-${m.from}`);
      li.append(el("p", m.text));
      for (const c of m.saved || []) {
        const live = this.snap.claims.find(x => x.id === c.id) || c;
        const chip = el("div", "", `saved saved-${live.sensitivity}`);
        chip.append(el("span", "", `dot dot-${live.sensitivity}`), el("b", capital(plainClaim(live.id, live.value))));
        chip.append(this.levelPicker(live, true));
        li.append(chip);
      }
      log.append(li);
    }
    root.append(log);
    const chips = el("div", "", "chat-chips");
    if (current.q === "start" && !q) {
      chips.append(
        button("Import from my AI assistant", () => { this.importOpen = true; this.renderDetail(); }, "chip-btn on"),
        button("Ask me a few questions", () => { this.chatMode = "questions"; this.chatLog.push({ from: "you", text: "Ask me a few questions." }); this.renderDetail(); }, "chip-btn"),
        button("I'll just use agents", () => { this.chatLog.push({ from: "you", text: "I'll just use agents." }, { from: "credence", text: "Good. Pick any agent on the map and try it. When it asks for something, you'll choose: allow once, allow for 90 days, or no." }); this.renderDetail(); }, "chip-btn"));
    } else if (q) {
      for (const c of q.chips) {
        const b = button(c, () => {
          if (q.multi) { this.picked.has(c) ? this.picked.delete(c) : this.picked.add(c); this.renderDetail(); return; }
          this.answer(q, c, c);
        }, `chip-btn${this.picked.has(c) ? " on" : ""}`);
        if (q.multi) b.setAttribute("aria-pressed", String(this.picked.has(c)));
        chips.append(b);
      }
      if (q.multi) {
        chips.append(button(this.picked.size ? `${q.done} (${this.picked.size})` : q.none, () => {
          const list = [...this.picked];
          this.picked = new Set();
          this.answer(q, list.join(", ") || q.none, list.length ? list.join(" and ") : null);
        }, "chip-btn chip-done"));
      }
      if (this.chatMode === "questions" && !q.gap) chips.append(button("Stop questions", () => { this.chatMode = null; this.chatLog.push({ from: "you", text: "That's enough for now." }, { from: "credence", text: "Fine. Credence will learn the rest as you use agents." }); this.renderDetail(); }, "chip-btn chip-done"));
    }
    const form = el("form", "", "chat-input");
    const input = el("input");
    input.type = "text";
    input.placeholder = q?.placeholder || "Tell Credence anything, e.g. \u201cI love hiking\u201d";
    input.setAttribute("aria-label", "Tell Credence about yourself");
    const send = button("Send", null, "");
    send.type = "submit";
    form.append(input, send);
    form.addEventListener("submit", e => {
      e.preventDefault();
      const text = input.value.trim();
      if (!text) return;
      if (q && !q.multi && q.placeholder) this.answer(q, text, text);
      else this.tell(text);
    });
    root.append(chips, form);
    if (current.q !== "start") root.append(button("Import what your AI assistant knows about you", () => { this.importOpen = true; this.renderDetail(); }, "import-btn"));
    const foot = el("p", "", "chat-foot");
    foot.append(document.createTextNode("Runs in plain code in your browser. Encrypted at rest. "), button("See an example", () => this.showExample(true), "link"));
    root.append(foot);
    requestAnimationFrame(() => { log.scrollTop = log.scrollHeight; if (this.chatFocus) input.focus({ preventScroll: true }); });
    return root;
  }

  /**
   * A fact typed in answer to a question agents asked.
   *
   * :param gap: The UNANSWERED_ASK entry.
   * :param text: What the visitor typed.
   * :return: The claim.
   */
  gapClaim(gap, text) {
    const level = defaultLevel(gap.id);
    return { id: gap.id, value: gap.number ? Number(String(text).replace(/[^\d.]/g, "")) : text.trim(), sensitivity: gap.sensitivity || level.sensitivity, share_days: level.share_days, provenance: "stated", layer: gap.id.startsWith("travel.") ? "travel" : "base", ttl_days: gap.id.startsWith("travel.") ? 14 : 180, confidence: 1, ...(gap.number ? { currency: "USD" } : {}) };
  }

  /**
   * The three sharing levels as a switch, plus the fact's time limit at the source. Both
   * change the fact for every agent at once; per-agent stops live on the agent's card.
   *
   * :param c: A claim.
   * :param compact: True inside a chat bubble.
   * :return: The element.
   */
  levelPicker(c, compact = false) {
    const box = el("div", "", `level${compact ? " level-compact" : ""}`);
    const group = el("div", "", "level-switch");
    group.setAttribute("role", "radiogroup");
    group.setAttribute("aria-label", `Who may get: ${plainClaim(c.id, c.value)}`);
    const budget = c.id.startsWith("budget.");
    for (const [level, info] of Object.entries(LEVELS)) {
      if (budget && level === "open") continue;
      const b = button(info.name, async () => {
        if (level === c.sensitivity) return;
        await this.credence.setClaimLevel(c.id, level, level === "sealed" ? null : defaultLevel(c.id, c.path || []).share_days || 90);
        await this.render();
      }, `level-btn level-${level}${c.sensitivity === level ? " on" : ""}`);
      b.setAttribute("role", "radio");
      b.setAttribute("aria-checked", String(c.sensitivity === level));
      group.append(b);
    }
    box.append(group);
    const line = el("small", "", "level-line");
    if (budget) line.append(document.createTextNode("Never sent to agents; Credence uses it to approve spending. "));
    else line.append(document.createTextNode(`${LEVELS[c.sensitivity].short} `));
    if (c.sensitivity !== "sealed") {
      const sel = el("select");
      sel.setAttribute("aria-label", "Stop sharing after");
      const until = c.share_until ? Date.parse(c.share_until) : null;
      const days = until ? Math.max(1, Math.round((until - Date.parse(this.snap.now)) / 86400000)) : 0;
      const opts = [[7, "for 7 days"], [30, "for 30 days"], [90, "for 90 days"], [365, "for a year"], [0, "with no time limit"]];
      if (days && !opts.some(([d]) => d === days)) opts.unshift([days, `until ${shortDate(c.share_until)}`]);
      for (const [d, label] of opts) {
        const o = el("option", label);
        o.value = String(d);
        o.selected = d === days;
        sel.append(o);
      }
      sel.addEventListener("change", async () => { await this.credence.setClaimLevel(c.id, c.sensitivity, Number(sel.value) || null); await this.render(); });
      line.append(document.createTextNode("Shared "), sel);
    }
    box.append(line);
    return box;
  }

  /**
   * The import panel: paste what an AI assistant remembers, review the facts found (with
   * their sharing level), and save the ones you tick. Runs in plain code; nothing is sent.
   *
   * :return: The element.
   */
  renderImport() {
    const box = el("div", "", "import");
    box.append(el("p", "Bring your context from your AI assistant", "kicker"));
    if (!this.importFound) {
      const how = el("p", "", "import-how");
      how.append(document.createTextNode("Ask ChatGPT, Claude or Gemini: "), el("q", "List everything you remember about me, including my preferences and interests, one fact per line."), document.createTextNode(" Or copy your saved memories from its settings. Paste the answer here. Credence reads it in your browser and sends it nowhere."));
      const area = el("textarea");
      area.rows = 7;
      area.placeholder = "- Is vegetarian\n- Lives in Austin, TX\n- Has a peanut allergy\n- Loves hiking and jazz";
      area.setAttribute("aria-label", "Pasted memory from your AI assistant");
      area.value = this.importText || "";
      area.addEventListener("input", () => { this.importText = area.value; });
      const row = el("div", "", "button-row");
      row.append(button("Find facts", async () => {
        const tax = await loadTaxonomy();
        this.importFound = parseMemory(area.value, tax).map(f => ({ ...f, keep: true }));
        this.renderDetail();
      }, "cta"), button("Cancel", () => { this.importOpen = false; this.renderDetail(); }, "link"));
      box.append(how, area, row);
      return box;
    }
    if (!this.importFound.length) {
      box.append(el("p", "I didn't find facts I can use in that. Credence understands diets, allergies, where you live, sizes, spending limits, and about 1,500 standard interests and shopping categories."));
      box.append(button("Try again", () => { this.importFound = null; this.renderDetail(); }, "secondary"));
      return box;
    }
    box.append(el("p", `Found ${this.importFound.length}. Untick anything you don't want Credence to keep. You can change who gets each one after saving.`));
    const list = el("ul", "", "import-list");
    for (const f of this.importFound) {
      const li = el("li");
      const label = el("label");
      const cb = el("input");
      cb.type = "checkbox";
      cb.checked = f.keep;
      cb.addEventListener("change", () => { f.keep = cb.checked; });
      const text = el("span");
      text.append(el("span", "", `dot dot-${f.claim.sensitivity}`), el("b", capital(plainClaim(f.claim.id, f.claim.value))), el("small", `${LEVELS[f.claim.sensitivity].name}. From: \u201c${f.source}\u201d`));
      label.append(cb, text);
      li.append(label);
      list.append(li);
    }
    const row = el("div", "", "button-row");
    row.append(button("Save these", async () => {
      const keep = this.importFound.filter(f => f.keep).map(f => f.claim);
      this.importOpen = false;
      this.importFound = null;
      this.importText = "";
      this.chatLog.push({ from: "you", text: `Imported from my AI assistant's memory (${keep.length} fact${keep.length === 1 ? "" : "s"}).` });
      for (const c of keep) { const q = QUESTIONS.find(x => x.has(new Set([c.id]))); if (q) this.chatAnswered.add(q.id); }
      await this.saveFromChat(keep, "Okay, nothing saved.");
    }, "cta"), button("Back", () => { this.importFound = null; this.renderDetail(); }, "link"));
    box.append(list, row);
    return box;
  }

  /**
   * Answer the current question.
   *
   * :param q: The question.
   * :param shown: What to show as the visitor's reply.
   * :param value: The chip or text to turn into claims, or null for none.
   */
  async answer(q, shown, value) {
    this.chatLog.push({ from: "you", text: shown });
    if (q.gap && value === "Not now") {
      await this.credence.dismissUnanswered(q.gap);
      this.chatLog.push({ from: "credence", text: "Okay. I won't ask about that again." });
      return this.render();
    }
    const claims = value === null ? [] : q.pick(value);
    if (value !== null && q.placeholder && !claims.length && value !== "Skip") {
      this.chatLog.push({ from: "credence", text: "I didn't catch that. Try again, or press Skip." });
      this.chatLog.push({ from: "credence", text: q.ask || "Try again?", q: q.id, gap: q.gap });
      return this.renderDetail();
    }
    this.chatAnswered.add(q.id);
    if (q.gap) await this.credence.dismissUnanswered(q.gap);
    await this.saveFromChat(claims, claims.length ? null : "Okay, nothing saved for that.");
  }

  /**
   * Take a typed sentence and save every fact found in it.
   *
   * :param text: What the visitor typed.
   */
  async tell(text) {
    this.chatLog.push({ from: "you", text });
    const claims = parseFacts(text, await loadTaxonomy());
    await this.saveFromChat(claims, claims.length ? null : "I didn't find a fact in that. I understand diets, allergies, where you live, sizes, spending limits, and about 1,500 standard interests and shopping categories, for example \u201cI love jazz\u201d or \u201clooking for a new laptop\u201d.");
  }

  /**
   * Save claims (each time-limited at its level's default) and show them with their level
   * switch, then redraw so the map grows.
   *
   * :param claims: Claims to save, possibly with share_days.
   * :param empty: The reply when there is nothing to save.
   */
  async saveFromChat(claims, empty) {
    this.chatFocus = true;
    if (!claims.length) {
      this.chatLog.push({ from: "credence", text: empty });
      return this.render();
    }
    const saved = [];
    for (const c of claims) {
      const r = await this.saveFact(c);
      if (r.ok) saved.push(r.claim);
    }
    this.chatLog.push({ from: "credence", text: saved.length ? "Saved. Each one shows who may get it; tap to change." : "I couldn't save that.", saved });
    await this.render();
  }

  /**
   * Save one fact with its time limit at the source.
   *
   * :param c: Claim fields, possibly with share_days.
   * :return: A promise of upsertClaim's result.
   */
  async saveFact(c) {
    const { share_days, ...claim } = c;
    if (share_days !== undefined) claim.share_until = share_days ? new Date(Date.parse(this.snap.now) + share_days * 86400000).toISOString() : null;
    return this.credence.upsertClaim(claim);
  }

  // ------------------------------------------------------------- the clear view

  /**
   * "What Credence knows": every claim as a plain sentence, grouped, with who may get it.
   */
  renderKnows() {
    const root = $("#knows-groups");
    root.replaceChildren();
    const groups = [["dietary", "Food and health"], ["budget", "Money"], ["sizing", "Sizes"], ["location", "Home"], ["travel", "Trips"], ["interest", "Interests"], ["intent", "Shopping for"], ["demographic", "About you"]];
    const claims = this.snap.claims.filter(c => !c.derived);
    const known = new Set(groups.map(([ns]) => ns));
    for (const [ns, title] of [...groups, ...[...new Set(claims.map(c => c.namespace))].filter(n => !known.has(n)).map(n => [n, n])]) {
      const mine = claims.filter(c => c.namespace === ns);
      if (!mine.length) continue;
      const box = el("article", "", "knows-group");
      box.append(el("h3", title));
      const ul = el("ul", "", "facts");
      for (const c of mine) {
        const li = el("li", "", `fact fact-${c.sensitivity} status-${c.status}`);
        const dot = el("span", "", `dot dot-${c.sensitivity}`);
        dot.setAttribute("aria-hidden", "true");
        const text = el("div", "", "fact-text");
        const label = el("strong", capital(plainClaim(c.id, c.value)));
        label.title = c.id;
        text.append(label);
        text.append(el("small", whoMay(c, this.mayGet || {}), "fact-who"));
        const meta = [c.source === "observed" || c.provenance === "inferred" ? "a guess from your browsing, not confirmed yet" : c.provenance === "confirmed" ? "you confirmed it" : "you said so"];
        meta.push(c.status === "decayed" ? "needs a quick re-check" : c.status === "inactive" ? "trip layer is off" : `fresh until ${shortDate(c.expires_at)}`);
        text.append(el("small", meta.join(" · "), "fact-meta"));
        text.append(this.levelPicker(c));
        const edit = button("Edit", () => this.openClaimDialog(c), "link");
        edit.setAttribute("aria-label", `Edit: ${plainClaim(c.id, c.value)}`);
        li.append(dot, text, edit);
        ul.append(li);
      }
      box.append(ul);
      root.append(box);
    }
  }

  /**
   * Every agent Credence knows, with what the real policy engine would decide for it now
   * (preview: no receipt). Feeds the map, the detail panel and the agent cards.
   *
   * :return: A promise of agent records.
   */
  async computeAgents() {
    const paused = this.snap.levers.paused;
    this.mayGet = {};
    const note = (id, label, how) => { (this.mayGet[id] ||= { gets: [], checks: [] })[how].push(label); };
    const sites = [
      ...Object.entries(this.config.merchants).filter(([role]) => role !== "legacy").map(([role, m]) => ({ ...m, kind: "Demo shop agent", purpose: PURPOSE_OF[role] })),
      ...Object.values(this.config.partners || {}).map(p => ({ ...p, kind: "Challenge agent" })),
    ];
    const out = [];
    for (const site of sites) {
      const grant = this.snap.grants.find(g => g.grantee_origin === site.origin);
      const allowed = Boolean(grant && !grant.problem);
      const verified = Boolean(this.snap.verified_origins?.[site.origin]);
      const a = { site, grant, allowed, verified, gets: [], wouldGet: [], sealedHere: [], never: [], later: [], blocked: [], last: null, off: paused || !allowed };
      a.last = [...this.snap.receipts].reverse().find(r => r.actor_origin === site.origin && (r.claims_disclosed || []).length) || null;
      a.used = this.snap.receipts.some(r => r.actor_origin === site.origin && ACTIVITY_ACTIONS.has(r.action));
      a.blocked = (this.snap.levers.rules || []).filter(r => r.origin === site.origin && r.effect === "block" && r.claim_id !== "*");
      if (site.purpose && verified) {
        const view = await this.credence.preview(site.origin, site.purpose);
        a.gets = view.decisions.filter(d => d.decision === "disclose");
        a.sealedHere = this.snap.claims.filter(c => !c.derived && c.sensitivity === "sealed" && c.status === "active" && view.decisions.some(d => d.claim_id === c.id));
        const rest = view.decisions.filter(d => d.decision !== "disclose" && !a.sealedHere.some(c => c.id === d.claim_id) && this.snap.claims.some(c => c.id === d.claim_id) && d.reason !== "lever_blocked");
        if (!allowed && !paused) {
          const hyp = await this.credence.previewIfAllowed(site.origin, site.purpose);
          a.wouldGet = hyp.decisions.filter(d => d.decision === "disclose" && !a.gets.some(g => g.claim_id === d.claim_id));
        }
        a.later = rest.filter(d => NOT_NOW.has(d.reason));
        a.never = rest.filter(d => !NOT_NOW.has(d.reason) && !a.wouldGet.some(w => w.claim_id === d.claim_id));
        if (!paused) {
          for (const d of a.gets) note(d.claim_id, site.label, "gets");
          if (allowed) for (const c of a.sealedHere) note(c.id, site.label, "checks");
        }
      }
      out.push(a);
    }
    return out;
  }

  /**
   * One agent's card: whether you've allowed it, what it gets (each fact stoppable for
   * this agent alone), what is checked privately, what it isn't told, and its terms.
   *
   * :param a: An agent record from computeAgents.
   * :return: The element.
   */
  agentCard(a) {
    const { site, grant } = a;
    const paused = this.snap.levers.paused;
    const card = el("article", "", `site-card ${a.allowed ? "" : "off"}`);
    const head = el("div", "", "site-head");
    const name = el("h3");
    const link = el("a", site.label);
    link.href = site.page || site.origin;
    link.target = "_blank";
    link.rel = "noopener";
    name.append(link);
    head.append(name, el("span", site.kind, `kind ${site.kind === "Demo shop agent" ? "kind-demo" : "kind-peer"}`));
    card.append(head);
    if (!site.purpose || !a.verified) {
      card.append(el("p", site.blurb || "", "site-why"));
      card.append(el("p", "This agent gets nothing from Credence. You type anything it needs, such as a price cap, in its own window.", "site-none"));
      return card;
    }
    card.append(el("p", `Why: ${PURPOSE_TEXT[site.purpose] || site.purpose.replace(/_/g, " ")}`, "site-why"));
    if (!a.allowed) {
      const box = el("div", "", "allow-box");
      box.append(el("p", grant?.problem ? REASONS[grant.problem] : "You haven't allowed this agent. It asks first; you choose."));
      if (a.wouldGet.length) box.append(chipRow("If you allow it, it also gets", a.wouldGet.map(d => capital(plainClaim(d.claim_id, d.value))), "chip-would", ""));
      const row = el("div", "", "button-row");
      row.append(button("Allow once", () => this.consent(site.origin, site.purpose, "once"), "secondary"), button("Allow for 90 days", () => this.consent(site.origin, site.purpose, "always"), "cta"));
      box.append(row);
      card.append(box);
    }
    const gets = el("div", "", "chip-row");
    gets.append(el("span", a.allowed ? "Gets" : "Gets anyway (any trusted agent)", "chip-label"));
    if (!a.gets.length) gets.append(el("span", paused ? "nothing while sharing is paused" : "nothing right now", "muted"));
    for (const d of a.gets) {
      const chip = el("span", "", "chip chip-gets chip-x");
      chip.append(el("span", capital(plainClaim(d.claim_id, d.value))));
      const x = button("\u00d7", async () => { await this.credence.addLever({ claim_id: d.claim_id, origin: site.origin, effect: "block" }); await this.render(); }, "chip-stop");
      x.setAttribute("aria-label", `Stop sharing ${plainClaim(d.claim_id, d.value)} with ${site.label}`);
      x.title = "Stop sharing this with this agent";
      chip.append(x);
      gets.append(chip);
    }
    card.append(gets);
    const checked = a.sealedHere.filter(c => c.namespace === "dietary");
    const home = a.sealedHere.filter(c => c.namespace !== "dietary");
    if (checked.length) card.append(chipRow("Checked privately", checked.map(c => capital(plainClaim(c.id, c.value))), "chip-private", ""));
    if (home.length) card.append(chipRow("Never leaves", home.map(c => capital(plainClaim(c.id, c.value))), "chip-private", ""));
    if (a.blocked.length) {
      const row = el("div", "", "chip-row");
      row.append(el("span", "Stopped for this agent", "chip-label"));
      for (const r of a.blocked) {
        const c = this.snap.claims.find(x => x.id === r.claim_id);
        const chip = el("span", "", "chip chip-never chip-x");
        chip.append(el("span", capital(plainClaim(r.claim_id, c?.value ?? ""))));
        const undo = button("Allow", async () => { await this.credence.removeLever(r.id); await this.render(); }, "chip-stop chip-undo");
        undo.setAttribute("aria-label", `Allow ${site.label} to get this again`);
        chip.append(undo);
        row.append(chip);
      }
      card.append(row);
    }
    const chipsOf = list => list.map(d => capital(plainClaim(d.claim_id, this.snap.claims.find(c => c.id === d.claim_id)?.value ?? "")));
    if (a.never.length) card.append(chipRow("Not told", chipsOf(a.never), "chip-never", ""));
    if (a.later.length) card.append(chipRow("Not right now", chipsOf(a.later), "chip-later", ""));
    if (grant) {
      const terms = grant.terms;
      const dl = el("dl", "", "site-terms");
      dl.append(el("dt", "May keep it"), el("dd", grant.problem ? "nothing (stopped)" : retentionText(terms.retention)));
      if (terms.budget_ceiling > 0 && a.allowed) dl.append(el("dt", "May spend"), el("dd", `up to ${money(terms.budget_ceiling)} an order without asking you. Credence enforces it; the agent isn't told your limit.`));
      dl.append(el("dt", grant.single_use ? "Allowed" : "Allowed until"), el("dd", grant.problem ? REASONS[grant.problem] : grant.single_use ? `once, within the hour (until ${new Date(grant.expires_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })})` : shortDate(grant.expires_at)));
      dl.append(el("dt", "Last shared"), el("dd", a.last ? `${ago(a.last.ts, this.snap.now)}: ${disclosedIds(a.last).map(id => plainClaim(id, valueOf(a.last, id, this.snap))).join(", ")}` : "never yet"));
      card.append(dl);
    }
    const row = el("div", "", "button-row");
    if (a.allowed) {
      row.append(button("Stop sharing with this agent", async () => {
        if (!confirm(`Stop sharing with ${site.label}'s agent? It gets no facts you keep for allowed agents, and cannot spend, until you allow it again.`)) return;
        await this.revokeGrant(site.origin);
      }, "secondary"));
    }
    if (site.ask) row.append(button("Try it with my Credence", () => this.askAssistant(site.ask), "link"));
    else if (!a.used) { const go = el("a", "Open its shop", "link-btn"); go.href = site.page || site.origin; go.target = "_blank"; go.rel = "noopener"; row.append(go); }
    card.append(row);
    return card;
  }

  /**
   * Answer an agent's request to be allowed.
   *
   * :param origin: The agent's origin.
   * :param purpose: Its purpose.
   * :param choice: "once", "always" or "no".
   */
  async consent(origin, purpose, choice) {
    const r = await this.credence.decideConsent(origin, purpose, choice);
    if (!r.ok) alert(r.reason);
    await this.render();
  }

  /**
   * Agents waiting for your answer, at the top of the Overview.
   */
  renderConsents() {
    const root = $("#consent-list");
    const pending = (this.snap.consents || []).filter(c => c.status === "pending");
    root.hidden = !pending.length;
    root.replaceChildren(...pending.map(c => {
      const card = el("div", "", "consent-card");
      const nss = [...new Set((PURPOSES_NS[c.purpose] || []))].map(ns => NS_WORDS[ns]).filter(Boolean);
      card.append(el("p", "", "consent-text"));
      card.firstChild.append(el("b", `${c.label}'s agent asked`), document.createTextNode(` to know ${nss.join(", ") || "about you"}, for ${PURPOSE_TEXT[c.purpose] || c.purpose}. ${ago(c.at, this.snap.now)}.`));
      const row = el("div", "", "button-row");
      row.append(button("Allow once", () => this.consent(c.origin, c.purpose, "once"), "secondary"), button("Allow for 90 days", () => this.consent(c.origin, c.purpose, "always"), "cta"), button("No", () => this.consent(c.origin, c.purpose, "no"), "link"));
      card.append(row);
      return card;
    }));
  }

  /**
   * The agents view, the map and the detail panel, from one computation.
   */
  async renderSharing() {
    const paused = this.snap.levers.paused;
    const top = $("#go-dark-top");
    top.querySelector(".share-label").textContent = paused ? "Sharing paused" : "Sharing on";
    top.classList.toggle("paused", paused);
    top.setAttribute("aria-pressed", String(paused));
    top.title = paused ? "Resume sharing with every agent" : "Pause sharing with every agent";
    $("#dark-banner-top").hidden = !paused;
    this.agents = await this.computeAgents();
    this.renderConsents();
    $("#sharing-map").replaceChildren(...this.agents.map(a => this.agentCard(a)));
    this.renderMap();
    this.renderDetail();
  }

  /**
   * The agent map: you in the middle, rings for how far a fact may travel, every agent on
   * the outside, and a line per agent showing what flows to it.
   */
  renderMap() {
    const W = 640, H = 470, cx = W / 2, cy = H / 2 + 4;
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    const mk = (tag, attrs, parent = svg) => { const n = document.createElementNS(ns, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); parent.append(n); return n; };
    const ringText = (r, text) => { const t = mk("text", { x: cx, y: cy - r + 15, class: "ring-label", "text-anchor": "middle" }); t.textContent = text; };
    mk("circle", { cx, cy, r: 196, class: "ring ring-open" });
    mk("circle", { cx, cy, r: 132, class: "ring ring-scoped" });
    mk("circle", { cx, cy, r: 70, class: "ring ring-home" });
    ringText(196, "any trusted agent");
    ringText(132, "agents you allow");
    const n = this.agents.length;
    const R = 196;
    const now = Date.parse(this.snap.now);
    const nodes = mk("g", {});
    const lines = mk("g", {});
    svg.insertBefore(lines, nodes);
    this.agents.forEach((a, i) => {
      const angle = -Math.PI / 2 + (i + 0.5) * (2 * Math.PI / n);
      const x = cx + R * Math.cos(angle), y = cy + R * Math.sin(angle);
      const gets = this.snap.levers.paused ? 0 : a.gets.length;
      const fresh = a.last && now - Date.parse(a.last.ts) < 5 * 60 * 1000;
      if (gets) mk("line", { x1: cx, y1: cy, x2: x, y2: y, class: `edge edge-gets${fresh ? " fresh" : ""}`, "stroke-width": 2 + gets * 1.5 }, lines);
      if (a.allowed && !this.snap.levers.paused && a.sealedHere.length) {
        const ox = 9 * Math.cos(angle + Math.PI / 2), oy = 9 * Math.sin(angle + Math.PI / 2);
        mk("line", { x1: cx + ox, y1: cy + oy, x2: cx + ox + (x - cx) * 0.36, y2: cy + oy + (y - cy) * 0.36, class: "edge edge-private" }, lines);
        mk("circle", { cx: cx + ox + (x - cx) * 0.36, cy: cy + oy + (y - cy) * 0.36, r: 4, class: "edge-stop" }, lines);
      }
      if (!gets) mk("line", { x1: cx, y1: cy, x2: x, y2: y, class: "edge edge-none" }, lines);
      const g = mk("g", { class: `node ${a.site.kind === "Demo shop agent" ? "node-demo" : "node-peer"}${a.off ? " node-off" : ""}${a.used || this.isExample() ? "" : " node-new"}${this.selected === a.site.origin ? " node-selected" : ""}`, tabindex: "0", role: "button", "aria-label": `${a.site.label}: ${gets ? `gets ${gets} fact${gets > 1 ? "s" : ""}` : "gets nothing"}. Show details.` }, nodes);
      mk("circle", { cx: x, cy: y, r: 27, class: "node-dot" }, g);
      const ini = mk("text", { x, y: y + 5, "text-anchor": "middle", class: "node-ini" }, g);
      ini.textContent = a.site.label.split(/[\s(]+/).filter(w => /^[A-Z]/.test(w)).slice(0, 2).map(w => w[0]).join("");
      const below = y > cy - 20;
      const lab = mk("text", { x, y: below ? y + 44 : y - 36, "text-anchor": "middle", class: "node-label" }, g);
      lab.textContent = a.site.label.replace(/\s*\(.*\)$/, "");
      if (!this.isExample() && (!a.allowed || !a.used)) {
        const tag = mk("text", { x, y: below ? y + 59 : y - 51, "text-anchor": "middle", class: `node-try${a.allowed ? "" : " node-ask"}` }, g);
        tag.textContent = !a.verified || !a.site.purpose ? "gets nothing" : (this.snap.consents || []).some(c => c.origin === a.site.origin && c.status === "pending") ? "waiting for you" : a.allowed ? "not used yet" : "asks first";
      }
      if (gets) {
        const badge = mk("g", { class: "node-badge" }, g);
        mk("circle", { cx: x + 20, cy: y - 20, r: 10 }, badge);
        const bt = mk("text", { x: x + 20, y: y - 16, "text-anchor": "middle" }, badge);
        bt.textContent = String(gets);
      }
      const pick = () => { this.selected = a.site.origin; this.renderMap(); this.renderDetail(); };
      g.addEventListener("click", pick);
      g.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } });
    });
    const home = this.snap.claims.filter(c => !c.derived && c.sensitivity === "sealed").length;
    const you = mk("g", { class: "you" });
    mk("circle", { cx, cy, r: 46, class: "you-dot" }, you);
    mk("path", { d: `M${cx + 15} ${cy - 12}A19 19 0 1 0 ${cx + 15} ${cy + 12}`, class: "you-c1" }, you);
    mk("circle", { cx, cy, r: 5, class: "you-core" }, you);
    const yt = mk("text", { x: cx, y: cy + 66, "text-anchor": "middle", class: "you-label" }, you);
    const factCount = this.snap.claims.filter(c => !c.derived).length;
    yt.textContent = `${this.isExample() ? "Sam" : "You"} · ${factCount} fact${factCount === 1 ? "" : "s"}, ${home} kept home`;
    $("#agent-map").replaceChildren(svg);
  }

  /**
   * The detail panel beside the map: the selected agent's card, or a summary.
   */
  renderDetail() {
    const root = $("#agent-detail");
    const a = this.agents?.find(x => x.site.origin === this.selected);
    if (!a) {
      const box = el("div");
      if (!this.isExample()) { root.replaceChildren(this.renderChat()); return; }
      box.append(el("p", "Example profile · fictional", "kicker"));
      box.append(el("h2", "Sam, who orders lunch online"));
      const ul = el("ul", "", "persona-facts");
      for (const c of this.snap.claims.filter(x => !x.derived && x.status === "active").slice(0, 6)) {
        const li = el("li");
        li.append(el("span", "", `dot dot-${c.sensitivity}`), el("span", capital(plainClaim(c.id, c.value))));
        ul.append(li);
      }
      box.append(ul, el("p", "Select an agent on the map to see what it gets, why, and for how long.", "muted"));
      box.append(button("Start my own Credence", () => this.showExample(false), "cta"));
      root.replaceChildren(box);
      return;
    }
    const back = button(this.isExample() ? "← Back to Sam" : "← Back to setup", () => { this.selected = null; this.renderMap(); this.renderDetail(); }, "link");
    root.replaceChildren(back, this.agentCard(a));
  }

  /**
   * The challenge sites Credence's assistant can call, with a one-click ask.
   */
  renderPartners() {
    const root = $("#partner-cards");
    if (root.childElementCount) return;
    for (const p of Object.values(this.config.partners || {})) {
      const card = el("article", "", "partner-card");
      const h = el("h3");
      const a = el("a", p.label);
      a.href = p.page;
      a.target = "_blank";
      a.rel = "noopener";
      h.append(a);
      card.append(h, el("p", p.blurb || ""));
      const row = el("div", "", "button-row");
      if (p.ask) row.append(button(`Ask: "${p.ask}"`, () => this.askAssistant(p.ask), "secondary"));
      card.append(row);
      root.append(card);
    }
    const steward = el("article", "", "partner-card steward");
    const h = el("h3");
    const a = el("a", "Steward and Saffron Table");
    a.href = "https://saffron-table-demo-87x.pages.dev/";
    a.target = "_blank";
    a.rel = "noopener";
    h.append(a);
    steward.append(h, el("p", "Steward is another entry that answers a café's yes-or-no questions about your allergies, diet and budget. Credence answers the same three questions in the same format, so a site built for Steward can ask Credence too. It answers from your own Credence window, with a receipt."));
    root.append(steward);
  }

  /**
   * "What just happened": the latest receipts as plain sentences.
   */
  renderActivity() {
    const items = [...this.snap.receipts].reverse().filter(r => ACTIVITY_ACTIONS.has(r.action));
    const fill = (feed, list) => {
      feed.replaceChildren();
      if (!list.length) {
        feed.append(el("li", "Nothing yet. Press \u201cSee how it works\u201d, or open a shop and use your Credence.", "muted"));
        return;
      }
      for (const r of list) {
        const li = el("li", "", `act act-${r.action}`);
        li.append(el("span", ago(r.ts, this.snap.now), "act-when"));
        li.append(el("p", sentence(r, o => this.label(o), this.snap)));
        if (r.details?.note) li.append(el("small", r.details.note, "muted"));
        feed.append(li);
      }
    };
    fill($("#activity-feed"), items.slice(0, 20));
    fill($("#recent-feed"), items.slice(0, 3));
    $("#activity-count").textContent = items.length ? String(items.length) : "";
  }

  /**
   * Run the sample story on this page: Credence Kitchen's question, answered by the real
   * engine, with a real receipt marked as a demo run.
   */
  async runStory() {
    if (!this.isExample() && !this.snap.claims.some(c => c.namespace === "dietary")) await this.showExample(true);
    const food = this.config.merchants.food;
    const steps = ["#step-ask", "#step-answer", "#step-private", "#step-proof"].map(s => $(s));
    steps.forEach(s => s.classList.remove("done", "active"));
    location.hash = "#overview";
    $("#story").hidden = false;
    this.selected = food.origin;
    const pause = ms => new Promise(r => setTimeout(r, ms));
    steps[0].classList.add("active");
    await pause(700);
    const answer = await this.credence.resolveForPeer(food.origin, { purpose: "food_ordering", note: "Demo run from the Credence page, as Credence Kitchen would ask." });
    steps[0].classList.replace("active", "done");
    steps[1].classList.add("active");
    const shared = Object.entries(answer.disclosed).map(([id, d]) => plainClaim(id, d.value));
    $("#story-answer").textContent = answer.ok === false ? answer.reason : `Shared: ${shared.join(", ") || "nothing"}, to keep ${retentionText(answer.retention_term)}. Not told: ${answer.withheld.map(w => CLAIM_NAMES[w.claim_id] || w.claim_id).join(", ") || "nothing"}.`;
    await pause(1100);
    steps[1].classList.replace("active", "done");
    steps[2].classList.add("active");
    const lf = answer.local_filter;
    $("#story-private").textContent = lf?.allowed ? `Credence read the menu itself: ${lf.allowed.length} dishes are safe for ${this.isExample() ? "Sam" : "you"}, ${lf.excluded.length} are not. The site sees only which ones, never the allergy.` : "Credence would check the menu itself; nothing about the allergy was sent.";
    await pause(1100);
    steps[2].classList.replace("active", "done");
    steps[3].classList.add("active");
    const check = await this.verify();
    $("#story-proof").textContent = check.ok ? `Logged and signed. All ${check.checked} receipts check out. See them under Activity.` : "The receipt log did not verify.";
    steps[3].classList.replace("active", "done");
    await this.render();
  }

  /**
   * Put a question in the assistant's chat box and scroll to it.
   *
   * :param text: The question.
   */
  askAssistant(text) {
    const box = document.querySelector("#agent-app textarea, #agent-app input[type=text]");
    location.hash = "#assistant";
    if (!box) return;
    box.value = text;
    box.dispatchEvent(new Event("input", { bubbles: true }));
    box.focus();
  }

  async verifyTop() {
    const out = $("#verify-top-result");
    const r = await this.verify();
    out.className = `verify ${r.ok ? "ok" : "bad"}`;
    out.textContent = r.ok ? `All ${r.checked} receipts check out: every hash links to the one before and every signature matches this browser's key (${this.snap.fingerprint.slice(0, 16)}…).` : `Broken: ${r.failures.map(f => `#${f.seq} ${f.problem}`).join(" ")}`;
  }

  renderClaims() {
    const body = $("#claims-table tbody");
    body.replaceChildren();
    for (const c of this.snap.claims) {
      const row = el("tr", "", `status-${c.status}`);
      const idCell = el("td");
      idCell.append(el("code", c.id));
      if (c.derived) idCell.append(el("small", ` derived from ${c.derived_from}`, "muted"));
      const valueCell = el("td");
      if (c.sensitivity === "sealed") {
        const masked = el("span", "•••••• ", "sealed-value");
        const reveal = button("Show", () => { masked.textContent = `${c.value} `; reveal.remove(); }, "link");
        reveal.setAttribute("aria-label", `Show the value of ${c.id}`);
        valueCell.append(masked, reveal);
      } else {
        valueCell.textContent = String(c.value);
      }
      const prov = el("td", `${c.provenance} · ${Number(c.confidence).toFixed(2)}`);
      const fresh = c.status === "decayed" ? "decayed: re-confirm" : c.status === "inactive" ? "layer off" : `until ${c.expires_at.slice(0, 10)}`;
      const actions = el("td", "", "row-actions");
      if (!c.derived) {
        actions.append(button("Edit", () => this.openClaimDialog(c), "link"));
        actions.append(button("Delete", async () => { if (confirm(`Delete ${c.id}? Sites will stop getting it.`)) await this.deleteClaim(c.id); }, "link danger-text"));
      }
      row.append(idCell, valueCell, el("td", "", "").appendChild(el("span", c.sensitivity, `pill pill-${c.sensitivity}`)).parentNode, prov, el("td", c.layer), el("td", fresh), actions);
      body.append(row);
    }
  }

  renderTravel() {
    const on = this.snap.travel.active;
    const toggle = $("#travel-toggle");
    toggle.textContent = on ? "Turn off the travel layer" : "Turn on the travel layer";
    toggle.setAttribute("aria-pressed", String(on));
    const dest = this.snap.claims.find(c => c.id === "travel.destination");
    if (dest) $("#travel-destination").textContent = dest.value;
    $("#travel-state").textContent = on ? `On until ${this.snap.travel.expires_at.slice(0, 10)}. location.current now reads ${dest?.value}.` : "Off. Base claims apply.";
  }

  renderGrants() {
    const list = $("#grant-list");
    list.replaceChildren();
    for (const g of this.snap.grants) {
      const card = el("article", "", `card grant ${g.problem ? "inactive" : ""}`);
      card.append(el("h3", g.label));
      card.append(el("p", g.grantee_origin, "muted mono"));
      const dl = el("dl");
      const t = g.terms;
      for (const [k, v] of [["Kinds of claims", t.namespaces.join(", ")], ["Spending ceiling", `${money(t.budget_ceiling)} per order`], ["May keep what it learns", retentionText(t.retention)], ["Ends", g.expires_at.slice(0, 10)], ["Narrows", t.path.slice(0, -1).join(" → ")], ["Status", g.problem ? REASONS[g.problem] : "Active"]]) {
        dl.append(el("dt", k), el("dd", v));
      }
      card.append(dl);
      const row = el("div", "", "button-row");
      if (g.status !== "revoked") {
        row.append(button("Revoke", async () => {
          if (!confirm(`Revoke ${g.label}'s grant? It will get no scoped claims and cannot spend until you grant again.`)) return;
          await this.revokeGrant(g.grantee_origin);
        }, "danger"));
      }
      row.append(button(g.status === "revoked" ? "Grant again" : "Change ceiling", async () => {
        const value = prompt(`Spending ceiling per order for ${g.label}, in USD:`, String(g.budget_ceiling));
        if (value === null) return;
        const result = await this.saveGrant({ grantee_origin: g.grantee_origin, namespaces: g.namespaces, budget_ceiling: Number(value), retention: g.retention, expires_at: g.expires_at });
        if (!result.ok) alert(result.reason);
      }, "secondary"));
      card.append(row);
      list.append(card);
    }
  }

  renderInbox() {
    const list = $("#inbox-list");
    list.replaceChildren();
    const items = this.snap.inbox;
    $("#inbox-count").textContent = items.length ? String(items.length) : "";
    if (!items.length) {
      list.append(el("p", "Nothing to confirm. Your claims are fresh and consistent.", "muted"));
      return;
    }
    for (const item of items) {
      const card = el("article", "", `card inbox-${item.kind}`);
      const row = el("div", "", "button-row");
      if (item.kind === "decay") {
        card.append(el("h3", `${item.claims.length} claim${item.claims.length > 1 ? "s" : ""} past their freshness date`));
        const ul = el("ul");
        for (const c of item.claims) ul.append(el("li", `${c.id}: ${c.value}`));
        card.append(ul, el("p", "They are withheld from every site until you re-confirm them.", "muted"));
        row.append(button("Still true: re-confirm all", () => this.resolveInbox(item.id)));
      } else if (item.kind === "contradiction") {
        card.append(el("h3", `${item.claim_id} = ${item.claim_value}, but you ordered ${item.observed}`));
        card.append(el("p", `${item.gift ? "The order was marked as a gift. " : ""}Your claim was not changed and is still shared as before. Is it still true?`, "muted"));
        row.append(button("It was an exception", () => this.resolveInbox(item.id, "mark_exception")));
        row.append(button("Update the claim", async () => {
          const v = prompt(`New value for ${item.claim_id}:`, String(item.claim_value));
          if (v !== null) await this.resolveInbox(item.id, "update_claim", v);
        }, "secondary"));
      } else if (item.kind === "promotion") {
        card.append(el("h3", item.assumption));
        card.append(el("p", item.source === "observed" ? `Learned while you browsed: ${item.observed}. It stays home until you confirm it.` : `Seen in ${item.observed}. Today it is shared as inferred, with lower confidence.`, "muted"));
        row.append(button("Yes, save as confirmed", () => this.resolveInbox(item.id, "promote")));
        row.append(button("Not now", () => this.resolveInbox(item.id, "dismiss"), "secondary"));
      }
      card.append(row);
      list.append(card);
    }
  }

  renderReceipts() {
    const body = $("#receipt-table tbody");
    body.replaceChildren();
    for (const r of [...this.snap.receipts].reverse()) {
      const row = el("tr");
      const hash = el("td");
      hash.append(el("code", r.hash.slice(0, 10)));
      hash.title = `hash ${r.hash}\nprev ${r.prev_hash}`;
      row.append(el("td", r.seq), el("td", new Date(r.ts).toLocaleString()), el("td", this.label(r.actor_origin)), el("td", r.action.replace(/_/g, " ")), el("td", disclosedIds(r).join(", ") || "—"), el("td", r.decision), el("td", r.retention_term ? retentionText(r.retention_term) : "—"), hash);
      body.append(row);
    }
  }

  renderTree() {
    const list = $("#grant-tree");
    list.replaceChildren();
    const tree = this.snap.grant_tree;
    const terms = n => `${n.namespaces.join(", ")} · up to ${money(n.budget_ceiling)} · keep ${retentionText(n.retention)} · at most ${n.max_sensitivity}`;
    const root = el("li");
    root.append(el("strong", tree.root.label), el("span", ` ${terms(tree.root)}`, "muted"));
    const branches = el("ul");
    for (const [role, node] of Object.entries(tree.categories)) {
      const li = el("li");
      li.append(el("strong", node.label), el("span", ` ${terms(node)}`, "muted"));
      const leaves = el("ul");
      for (const g of this.snap.grants.filter(x => x.role === role)) leaves.append(el("li", `${g.label}: ${terms(g.terms)}${g.problem ? ` (${REASONS[g.problem]})` : ""}`));
      if (leaves.children.length) li.append(leaves);
      branches.append(li);
    }
    root.append(branches);
    list.append(root);
  }

  renderLevers() {
    const paused = this.snap.levers.paused;
    const dark = $("#go-dark");
    dark.textContent = paused ? "Resume sharing" : "Go dark";
    dark.setAttribute("aria-pressed", String(paused));
    $("#dark-banner").hidden = !paused;
    const body = $("#lever-table tbody");
    body.replaceChildren();
    const sites = Object.values(this.config.merchants).filter(m => this.snap.verified_origins[m.origin]);
    for (const c of this.snap.claims.filter(x => !x.derived)) {
      const row = el("tr", "", `status-${c.status}`);
      const idCell = el("td");
      idCell.append(el("code", c.id));
      if (c.source === "observed") idCell.append(el("small", ` learned${c.provenance === "inferred" ? ", unconfirmed" : ""}`, "muted"));
      const received = (this.snap.recipients[c.id] || []).map(o => this.label(o));
      const may = c.sensitivity === "sealed" ? "nobody (applied locally)" : c.sensitivity === "open" ? "any verified site" : this.snap.grants.filter(g => !g.problem && g.terms.namespaces.includes(c.namespace) && SENSITIVITY_RANK[c.sensitivity] <= SENSITIVITY_RANK[g.terms.max_sensitivity]).map(g => g.label).join(", ") || "no site";
      const switches = el("td");
      const chips = el("ul", "", "lever-chips");
      for (const r of this.snap.levers.rules.filter(x => x.claim_id === c.id || x.claim_id === "*")) {
        const li = el("li", `${r.effect === "block" ? "off" : "on"} for ${r.origin === "*" ? "all sites" : this.label(r.origin)}${r.purpose === "*" ? "" : `, ${r.purpose.replace(/_/g, " ")}`} `);
        li.append(button("×", () => this.removeLever(r.id), "link"));
        li.lastChild.setAttribute("aria-label", `Remove this switch on ${c.id}`);
        chips.append(li);
      }
      if (chips.children.length) switches.append(chips);
      else switches.textContent = "—";
      const gated = c.source === "observed" && c.provenance === "inferred" && c.sensitivity !== "sealed";
      row.append(idCell, el("td", c.sensitivity), el("td", received.join(", ") || "nobody yet"), el("td", gated ? `once you confirm it: ${may}` : may), switches);
      body.append(row);
    }
    const fill = (sel, options) => {
      const node = $(sel);
      const keep = node.value;
      node.replaceChildren(...options.map(([value, text]) => { const o = el("option", text); o.value = value; return o; }));
      if (options.some(([v]) => v === keep)) node.value = keep;
    };
    const claimOptions = this.snap.claims.filter(x => !x.derived).map(x => [x.id, x.id]);
    fill("#lever-claim", [["*", "every claim"], ...claimOptions]);
    fill("#lever-site", [["*", "all sites"], ...sites.map(m => [m.origin, m.label])]);
    fill("#willed-claim", this.snap.claims.filter(x => !x.derived && x.sensitivity !== "sealed" && x.status === "active").map(x => [x.id, `${x.id} = ${x.value}`]));
    fill("#willed-site", sites.map(m => [m.origin, m.label]));
    const willed = $("#willed-list");
    willed.replaceChildren();
    for (const w of [...this.snap.willed].reverse().slice(0, 6)) {
      willed.append(el("li", `${w.claim_id} → ${this.label(w.origin)} (${w.purpose.replace(/_/g, " ")}): ${w.state === "waiting" ? `waiting until ${new Date(w.expires_at).toLocaleTimeString()}` : w.state} `));
    }
  }

  async submitLever(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData($("#lever-form")));
    const result = await this.addLever(fields);
    const error = $("#lever-error");
    error.hidden = result.ok;
    if (!result.ok) error.textContent = result.reason;
  }

  async submitWilled(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData($("#willed-form")));
    const result = await this.willDisclosure(fields);
    const error = $("#willed-error");
    error.hidden = result.ok;
    if (!result.ok) error.textContent = result.reason;
  }

  renderClock() {
    const off = this.snap.clock_offset_days;
    $("#clock-state").textContent = off ? `Credence's clock is ${off} days ahead: ${this.snap.now.slice(0, 10)}.` : "Credence's clock is on real time.";
  }

  renderMerchants() {
    const list = $("#merchant-links");
    list.replaceChildren();
    for (const [role, m] of Object.entries(this.config.merchants)) {
      if (role === "legacy") continue;
      const li = el("li");
      const a = el("a", m.label);
      a.href = m.page || m.origin;
      a.target = "_blank";
      a.rel = "noopener";
      li.append(a, el("small", ` ${m.blurb || ""} · ${new URL(m.origin).host}`, "muted"));
      list.append(li);
    }
    const site = $("#preview-site");
    site.replaceChildren();
    for (const m of Object.values(this.config.merchants)) {
      const o = el("option", m.label);
      o.value = m.origin;
      site.append(o);
    }
    const stranger = el("option", "An unknown site");
    stranger.value = "https://unknown.example";
    site.append(stranger);
    $("#network-url").textContent = `${this.config.self.base.replace(/\/$/, "")}/credence`;
    $("#wrap-url").value = this.config.merchants.legacy?.page || "";
  }

  // ------------------------------------------------------------- page wiring

  openClaimDialog(claim) {
    const dialog = $("#claim-dialog");
    const form = $("#claim-form");
    $("#claim-dialog-title").textContent = claim ? `Edit ${claim.id}` : "Add a claim";
    for (const k of ["id", "value", "sensitivity", "provenance", "confidence", "layer", "ttl_days"]) {
      form.elements[k].value = claim ? String(claim[k]) : { id: "", value: "", sensitivity: "scoped", provenance: "stated", confidence: "1", layer: "base", ttl_days: "180" }[k];
    }
    form.elements.id.readOnly = Boolean(claim);
    $("#claim-error").hidden = true;
    dialog.showModal();
  }

  async submitClaim(event) {
    event.preventDefault();
    const form = $("#claim-form");
    const fields = Object.fromEntries(new FormData(form));
    const result = await this.upsertClaim(fields);
    if (!result.ok) {
      const error = $("#claim-error");
      error.textContent = result.reason;
      error.hidden = false;
      form.elements[result.field]?.focus();
      return;
    }
    $("#claim-dialog").close();
  }

  async runPreview(event) {
    event.preventDefault();
    // The user's own view: every claim, sealed ones included, with the true reason.
    const result = await this.credence.preview($("#preview-site").value, $("#preview-purpose").value);
    const table = $("#preview-table");
    const body = table.querySelector("tbody");
    body.replaceChildren();
    for (const d of result.decisions) {
      const row = el("tr", "", `decision-${d.decision}`);
      row.append(el("td", d.claim_id), el("td", d.decision === "disclose" ? `disclose: ${d.value}` : d.decision), el("td", d.explanation));
      body.append(row);
    }
    table.hidden = false;
  }

  async verifyChain() {
    const out = $("#verify-result");
    const result = await this.verify();
    out.className = `verify ${result.ok ? "ok" : "bad"}`;
    out.textContent = result.ok ? `Chain verified: ${result.checked} entries, every link, hash and signature checks out.` : `Chain broken: ${result.failures.map(f => `#${f.seq} ${f.problem}`).join(" ")}`;
  }

  async tamperTest() {
    const out = $("#verify-result");
    const log = structuredClone(this.snap.receipts);
    if (!log.length) { out.textContent = "No receipts yet to tamper with."; return; }
    const target = log[Math.floor(log.length / 2)];
    target.decision = `${target.decision} `; // one byte
    const result = await verifyLog(log, this.snap.public_key);
    out.className = `verify ${result.ok ? "ok" : "bad"}`;
    out.textContent = `Tamper test on a copy: added one space to receipt #${target.seq}. ${result.ok ? "Not detected (unexpected)." : `Detected: ${result.failures.map(f => `#${f.seq} ${f.problem}`).join(" ")}`} Your real log is unchanged.`;
  }

  async exportReceipts() {
    const bundle = await this.credence.exportBundle();
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
    const a = el("a");
    a.href = URL.createObjectURL(blob);
    a.download = `credence-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  wire() {
    $("#add-claim").addEventListener("click", () => this.openClaimDialog(null));
    $("#add-claim-top").addEventListener("click", () => this.openClaimDialog(null));
    $("#go-dark-top").addEventListener("click", () => this.setPaused(!this.snap.levers.paused));
    $("#verify-top").addEventListener("click", () => this.verifyTop());
    $("#story-run").addEventListener("click", () => this.runStory());
    $("#story-run-2").addEventListener("click", () => this.runStory());
    // Links into the controls open them.
    $("#tour-close").addEventListener("click", () => { $("#story").hidden = true; });
    $("#tax-q").addEventListener("input", async e => {
      const tax = await loadTaxonomy();
      const have = new Set(this.snap.claims.map(c => c.id));
      const list = $("#tax-results");
      list.replaceChildren(...searchSegments(tax, e.target.value).map(seg => {
        const c = segmentClaim(seg);
        const li = el("li");
        li.append(el("span", seg.branch === "intent" ? "Shopping for" : seg.branch === "interest" ? "Interest" : "About you", "tax-branch"), el("span", seg.path.join(" › "), "tax-path"), el("span", LEVELS[c.sensitivity].name, `tax-level tag-${c.sensitivity}`));
        const add = button(have.has(c.id) ? "Added" : "Add", async () => { await this.saveFact(c); add.textContent = "Added"; add.disabled = true; await this.render(); }, "secondary");
        add.disabled = have.has(c.id);
        li.append(add);
        return li;
      }));
    });
    $("#see-example").addEventListener("click", () => this.showExample(true));
    $("#leave-example").addEventListener("click", () => this.showExample(false));
    // One view at a time: the hash names a view or anything inside one.
    const route = () => {
      const target = (location.hash && document.querySelector(location.hash)) || $("#overview");
      const view = target.closest("[data-view]") || $("#overview");
      for (const v of document.querySelectorAll("[data-view]")) v.hidden = v !== view;
      for (const t of document.querySelectorAll("[data-tab]")) t.classList.toggle("active", t.dataset.tab === view.dataset.view);
      for (const t of document.querySelectorAll("[data-tab]")) t.toggleAttribute("aria-current", t.dataset.tab === view.dataset.view);
      if (target !== view) target.scrollIntoView({ block: "start" }); else window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", route);
    route();
    $("#claim-form").addEventListener("submit", e => this.submitClaim(e));
    $("#claim-cancel").addEventListener("click", () => $("#claim-dialog").close());
    $("#travel-toggle").addEventListener("click", () => this.setTravel(!this.snap.travel.active));
    $("#preview-form").addEventListener("submit", e => this.runPreview(e));
    $("#verify-chain").addEventListener("click", () => this.verifyChain());
    $("#tamper-demo").addEventListener("click", () => this.tamperTest());
    $("#export-receipts").addEventListener("click", () => this.exportReceipts());
    $("#go-dark").addEventListener("click", () => this.setPaused(!this.snap.levers.paused));
    $("#lever-form").addEventListener("submit", e => this.submitLever(e));
    $("#willed-form").addEventListener("submit", e => this.submitWilled(e));
    $("#clock-plus").addEventListener("click", async () => { await this.credence.setClockOffset((this.snap.clock_offset_days || 0) + 31); await this.render(); });
    $("#clock-reset").addEventListener("click", async () => { await this.credence.setClockOffset(0); await this.render(); });
    $("#reset-all").addEventListener("click", async () => { if (confirm("Start over from the seed persona? This erases this browser's claims, grants and receipts.")) { await this.credence.reset(); await this.render(); } });
    $("#wrap-form").addEventListener("submit", e => { e.preventDefault(); this.gate.check($("#wrap-url").value); });
    $("#wrap-tampered").addEventListener("click", e => { e.preventDefault(); $("#wrap-url").value = this.config.merchants.legacy?.tampered || ""; this.gate.check($("#wrap-url").value); });
    // Another Credence window (the one a merchant opened) writes to the same store.
    window.addEventListener("storage", e => { if (e.key === STORAGE_KEY) this.render(); });
    document.addEventListener("visibilitychange", () => { if (!document.hidden) this.render(); });
  }

  static async start() {
    try {
      const [credence, config] = await Promise.all([openCredence(), readConfig()]);
      const page = new App(credence, config);
      App.page = page;
      page.gate = new TrustGate(page, $("#wrap-result"));
      page.renderMerchants();
      page.wire();
      await page.render();
    } catch (error) {
      $("#app-status").textContent = `Credence could not start: ${error.message}`;
      console.error(error);
    }
  }
}

const NOT_NOW = new Set(["layer_inactive", "decayed", "unconfirmed_observation", "paused", "lever_blocked"]);
const CLAIM_NAMES = { "budget.food.order_ceiling": "the food budget", "budget.travel.trip_ceiling": "the trip budget", "location.home": "the home city", "location.current": "the current location", "location.delivery_instructions": "the delivery note", "dietary.pattern": "the diet" };
const PURPOSES_NS = { food_ordering: ["dietary", "location"], fashion_shopping: ["sizing", "travel", "interest"], travel_booking: ["location", "travel", "interest"], general: ["sizing", "interest"] };
const NS_WORDS = { dietary: "how you eat", location: "where you are", sizing: "your sizes", travel: "your trip", interest: "your interests" };
const PURPOSE_OF = { food: "food_ordering", fashion: "fashion_shopping", travel: "travel_booking" };
const PURPOSE_TEXT = { food_ordering: "suggesting food you can eat and delivering it", fashion_shopping: "suggesting clothes that fit and suit your trip", travel_booking: "planning and pricing trips" };
const ACTIVITY_ACTIONS = new Set(["resolve_context", "share_with_partner", "local_filter", "check_item", "authorize_purchase", "willed_disclosure", "ask_steward", "grant_revoked", "revoke_grant", "escalation_decided"]);

/**
 * :param s: Text.
 * :return: The text with its first letter in capitals.
 */
function capital(s) { return s ? s[0].toUpperCase() + s.slice(1) : s; }

/**
 * :param iso: An ISO date.
 * :return: Like "Jan 31, 2027".
 */
function shortDate(iso) { return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }); }

/**
 * :param iso: When it happened.
 * :param nowIso: Credence's now.
 * :return: Like "2 min ago".
 */
function ago(iso, nowIso) {
  const s = Math.max(0, (Date.parse(nowIso) - Date.parse(iso)) / 1000);
  if (s < 50) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} days ago`;
}

/**
 * Who may receive a claim, in a few words.
 *
 * :param c: A claim view.
 * :param mayGet: {claim_id: {gets: [site labels], checks: [site labels]}}, from the sharing view.
 * :return: Text.
 */
function whoMay(c, mayGet) {
  const m = mayGet[c.id] || { gets: [], checks: [] };
  if (c.sensitivity === "sealed") return `Never leaves this browser.${m.checks.length ? ` Credence checks it for the agents of ${m.checks.join(", ")}.` : ""}`;
  if (m.gets.length) return `Shared with the agents of ${m.gets.join(", ")}.`;
  if (c.status !== "active") return "Not shared right now.";
  if (c.namespace === "budget") return "Not sent. Credence uses it to approve spending.";
  return c.sensitivity === "open" ? "Any trusted agent that asks may know this." : "No agent gets this right now.";
}

/**
 * A row of chips with a label.
 *
 * :param label: The row's label.
 * :param items: Chip texts.
 * :param cls: The chip class.
 * :param empty: Text when there are none.
 * :return: The element.
 */
function chipRow(label, items, cls, empty) {
  const row = el("div", "", "chip-row");
  row.append(el("span", label, "chip-label"));
  if (!items.length) { row.append(el("span", empty, "muted")); return row; }
  for (const t of items) row.append(el("span", t, `chip ${cls}`));
  return row;
}

/**
 * The value a receipt disclosed for a claim (envelopes carry it), else the current value.
 *
 * :param r: A receipt.
 * :param id: A claim id.
 * :param snap: The snapshot.
 * :return: The value.
 */
function valueOf(r, id, snap) {
  const env = (r.claims_disclosed || []).find(d => typeof d !== "string" && d.claim_id === id);
  return env?.value ?? snap.claims.find(c => c.id === id)?.value ?? "";
}

/**
 * One receipt as a plain sentence.
 *
 * :param r: A receipt.
 * :param label: Origin to label.
 * :param snap: The snapshot.
 * :return: Text.
 */
function sentence(r, label, snap) {
  const who = label(r.actor_origin);
  const facts = disclosedIds(r).map(id => plainClaim(id, valueOf(r, id, snap)));
  const keep = r.retention_term ? ` It may keep that for ${retentionText(r.retention_term)}.` : "";
  switch (r.action) {
    case "resolve_context": return facts.length ? `${who} asked for ${String(r.purpose || "").replace(/_/g, " ")} and learned: ${facts.join(", ")}.${keep}` : `${who} asked and learned nothing (${r.decision}).`;
    case "share_with_partner": return facts.length ? `Your assistant told ${who}: ${facts.join(", ")}.${keep}` : `Your assistant asked ${who} and told it nothing about you.`;
    case "local_filter": return `Credence checked ${who}'s menu here: ${r.decision}. Your allergies were not sent.`;
    case "check_item": return `Credence checked dishes for ${who}: ${r.decision}. Pass or fail only.`;
    case "authorize_purchase": return `${who} asked to spend: ${r.decision}.`;
    case "willed_disclosure": return `You handed ${who} one thing, once: ${facts.join(", ")}.`;
    case "ask_steward": return `${who} asked yes/no questions: ${r.decision}. Nothing else left.`;
    default: return `${who}: ${r.action.replace(/_/g, " ")}, ${r.decision}.`;
  }
}

/**
 * The claim ids a receipt disclosed, from either receipt format (ids, or envelopes).
 *
 * :param receipt: A receipt entry.
 * :return: Claim ids.
 */
function disclosedIds(receipt) {
  return (receipt.claims_disclosed || []).map(d => (typeof d === "string" ? d : d.claim_id));
}

App.ready = typeof window !== "undefined" ? App.start() : Promise.resolve();
