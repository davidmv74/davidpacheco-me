// The Credence page: claims, layers, grants, preview, inbox, receipts, wrapping and demo
// controls. The page's buttons and the assistant's site actions call the same methods on
// App.page, so both follow one set of rules (the Credence core).
import { openCredence, readConfig } from "./store.js";
import { STORAGE_KEY, money } from "./core/credence.js";
import { REASONS, SENSITIVITY_RANK, retentionText } from "./core/policy.js";
import { verifyLog } from "./core/receipts.js";
import { TrustGate, trustVerdict } from "./core/trust.js";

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
    const check = await verifyLog(snap.receipts, snap.public_key);
    return {
      now: snap.now,
      claims: snap.claims.map(c => ({
        id: c.id, value: c.sensitivity === "sealed" ? "(sealed: value hidden from the assistant)" : c.value,
        sensitivity: c.sensitivity, provenance: c.provenance, confidence: c.confidence, layer: c.layer, status: c.status, fresh_until: c.expires_at,
      })),
      travel_layer: { active: snap.travel.active, until: snap.travel.expires_at || null },
      grants: snap.grants.map(g => ({ site: g.label, origin: g.grantee_origin, kinds: g.terms.namespaces, spend_ceiling: g.terms.budget_ceiling, retention: g.terms.retention, tree_path: g.terms.path, expires: g.expires_at, status: g.problem || g.status })),
      sharing_paused: snap.levers.paused,
      levers: snap.levers.rules.map(r => ({ claim: r.claim_id, site: r.origin === "*" ? "all sites" : this.label(r.origin), purpose: r.purpose, effect: r.effect })),
      willed: snap.willed.map(w => ({ claim: w.claim_id, site: this.label(w.origin), purpose: w.purpose, state: w.state })),
      inbox: snap.inbox.map(i => ({ id: i.id, kind: i.kind, claim: i.claim_id, observed: i.observed, assumption: i.assumption, claims: i.claims?.map(c => c.id) })),
      receipts: { count: snap.receipts.length, chain_verifies: check.ok, latest: snap.receipts.slice(-8).map(r => ({ seq: r.seq, site: this.label(r.actor_origin), action: r.action, disclosed: disclosedIds(r).map(id => this.isSealed(id) ? "(sealed)" : id), decision: r.decision, retention: r.retention_term })) },
      sites: Object.values(this.config.merchants).map(m => ({ label: m.label, origin: m.origin })),
    };
  }

  /**
   * Preview a site's view for a purpose (no receipt).
   *
   * :param origin: The site origin.
   * :param purpose: The purpose.
   * :return: A promise of the decisions, sealed values never included.
   */
  async preview(origin, purpose) {
    const result = await this.credence.preview(origin, purpose);
    return { ok: true, site: this.label(origin), verified: result.verified, purpose, decisions: result.decisions.map(d => ({ claim: d.claim_id, decision: d.decision, value: d.decision === "disclose" ? d.value : undefined, why: d.explanation })) };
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

  /**
   * Whether a claim id is sealed, so the assistant overview can hide it.
   *
   * :param id: A claim id.
   * :return: True when sealed.
   */
  isSealed(id) {
    return this.snap?.claims.some(c => c.id === id && c.sensitivity === "sealed");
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
    const m = Object.values(this.config.merchants).find(x => x.origin === origin);
    if (m) return m.label;
    const w = this.snap?.wrapped?.[origin];
    if (w) return w.label;
    try { return new URL(origin).host; } catch { return origin; }
  }

  // ------------------------------------------------------------- rendering

  async render() {
    this.snap = await this.credence.snapshot();
    this.renderClaims();
    this.renderTravel();
    this.renderGrants();
    this.renderTree();
    this.renderLevers();
    this.renderInbox();
    this.renderReceipts();
    this.renderClock();
    $("#key-fingerprint").textContent = this.snap.fingerprint;
    $("#app-status").textContent = `Holding ${this.snap.claims.filter(c => !c.derived).length} claims and ${this.snap.grants.filter(g => !g.problem).length} active grants for ${this.snap.persona.display_name || "Demo User"} (fictional).`;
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
    const result = await this.preview($("#preview-site").value, $("#preview-purpose").value);
    const table = $("#preview-table");
    const body = table.querySelector("tbody");
    body.replaceChildren();
    for (const d of result.decisions) {
      const row = el("tr", "", `decision-${d.decision}`);
      row.append(el("td", d.claim), el("td", d.decision === "disclose" ? `disclose: ${d.value}` : d.decision), el("td", d.why));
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
