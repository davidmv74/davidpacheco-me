// The Credence window: what the user sees when another site asks their Credence.
//
// It opens on Credence's own origin, so the address bar shows whose window it is. It
// lists each request and the decision code made, and when a purchase goes past a grant's
// edge, it asks the one question: approve once, approve and raise the ceiling, or deny.

import { openCredence } from "../store.js";
import { plainClaim } from "../core/credence.js";

const REASON_TEXT = {
  paused: "sharing paused",
  lever_blocked: "switched off by you",
  unconfirmed_observation: "learned, not yet confirmed",
  above_sensitivity_ceiling: "above the grant's sensitivity",
  namespace_not_granted: "not covered by the grant",
  grant_revoked: "grant revoked",
  grant_expired: "grant expired",
  no_grant: "no grant",
  requester_unverified: "site not verified",
  decayed: "needs re-confirming",
  layer_inactive: "layer off",
  not_found: "no such claim",
};

/**
 * Make an element with text and a class.
 *
 * :param tag: The tag name.
 * :param text: Its text.
 * :param cls: Its class.
 * :return: The element.
 */
function el(tag, text = "", cls = "") {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}

/**
 * The window's panel and its log.
 */
export class CredenceWindow {
  static list = null;
  static config = null;
  static sense = null;
  static origin = "";
  static since = new Date().toISOString();

  /**
   * Draw the window's frame.
   *
   * :param config: The deployment config, for merchant labels.
   */
  static mount(config) {
    CredenceWindow.config = config;
    document.title = "Credence";
    const sheet = document.createElement("link");
    sheet.rel = "stylesheet";
    sheet.href = new URL("../styles.css", import.meta.url).href;
    const icon = document.createElement("link");
    icon.rel = "icon";
    icon.href = new URL("../favicon.svg", import.meta.url).href;
    document.head.append(sheet, icon);
    document.body.className = "credence-window";
    const header = el("header", "", "cw-header");
    header.append(el("span", "Credence", "brand"), el("small", "your context, your rules"));
    const intro = el("p", "Another site asked your Credence. Each answer below was decided by your policy, in code, and written to your signed receipt log.", "cw-intro");
    const who = el("p", "", "cw-who");
    who.id = "cw-who";
    try {
      const opener = document.referrer ? new URL(document.referrer).origin : "";
      CredenceWindow.origin = opener;
      who.textContent = opener ? `Connected to ${CredenceWindow.label(opener)} (${opener})` : "Connected to the site that opened this window.";
    } catch {
      who.textContent = "Connected to the site that opened this window.";
    }
    CredenceWindow.list = el("ol", "", "cw-log");
    CredenceWindow.list.setAttribute("aria-live", "polite");
    const foot = el("p", "Closing this window disconnects the site. Manage grants and see every receipt on your Credence page.", "cw-foot");
    const link = el("a", "Open my Credence page");
    link.href = new URL("../index.html", import.meta.url).href;
    link.target = "credence-main";
    foot.append(" ", link);
    // The privacy sense: always visible, redrawn on every decision.
    CredenceWindow.sense = el("section", "", "cw-sense");
    CredenceWindow.sense.setAttribute("aria-label", "What this site can see now");
    CredenceWindow.sense.setAttribute("aria-live", "polite");
    const main = el("main", "", "cw-main");
    main.append(intro, who, CredenceWindow.list, foot);
    document.body.append(header, CredenceWindow.sense, main);
    CredenceWindow.refreshSense();
  }

  /**
   * Words for a retention term.
   *
   * :param term: "transaction_only", "days:N" or null.
   * :return: Short text.
   */
  static keep(term) {
    return !term || term === "transaction_only" ? "this order only" : `${term.replace("days:", "")} days`;
  }

  /**
   * Redraw the privacy strip: what the connected site can see right now, under what grant
   * and retention terms, and whether sharing is paused.
   *
   * :return: A promise that settles when drawn.
   */
  static async refreshSense() {
    const strip = CredenceWindow.sense;
    if (!strip || !CredenceWindow.origin) return;
    let view;
    try {
      view = await (await openCredence()).sessionView(CredenceWindow.origin, CredenceWindow.since);
    } catch {
      return;
    }
    strip.replaceChildren();
    strip.className = `cw-sense${view.paused ? " dark" : ""}`;
    const seen = Object.entries(view.session);
    strip.append(el("strong", view.paused ? "Gone dark: " : `${view.label} can see: `));
    if (view.paused) strip.append(el("span", "nothing. You paused all sharing."));
    else if (!seen.length) strip.append(el("span", "nothing yet this visit."));
    else strip.append(el("span", seen.map(([id, d]) => d.value === undefined ? id : `${plainClaim(id, d.value)} (keep: ${CredenceWindow.keep(d.retention_term)})`).join(", ")));
    const terms = el("small");
    if (!view.verified) terms.textContent = "Not a site your Credence verified.";
    else if (!view.grant || view.grant.status !== "active") terms.textContent = `No active grant${view.grant ? ` (${view.grant.status.replace(/_/g, " ")})` : ""}.`;
    else terms.textContent = `Grant: ${view.grant.namespaces.join(", ")} · up to $${view.grant.budget_ceiling} · keep: ${CredenceWindow.keep(view.grant.retention)} · via ${view.grant.path.join(" → ")}`;
    const extra = [];
    if (view.blocked.length) extra.push(`switched off: ${view.blocked.map(b => b === "*" ? "everything" : b).join(", ")}`);
    if (view.willed_waiting.length) extra.push(`handed over once, waiting: ${view.willed_waiting.join(", ")}`);
    if (view.observations) extra.push(`${view.observations} observation${view.observations > 1 ? "s" : ""} this visit, kept home`);
    strip.append(terms);
    if (extra.length) strip.append(el("small", extra.join(" · ")));
  }

  /**
   * A site's label from config, or its host.
   *
   * :param origin: An origin.
   * :return: The label.
   */
  static label(origin) {
    const m = Object.values(CredenceWindow.config?.merchants || {}).find(x => x.origin === origin);
    if (m) return m.label;
    try { return new URL(origin).host; } catch { return origin; }
  }

  /**
   * Add one request and its decision to the log.
   *
   * :param action: The operation name.
   * :param origin: The calling origin.
   * :param answer: What Credence answered.
   */
  static log(action, origin, answer) {
    if (!CredenceWindow.list) return;
    const item = el("li", "", "cw-entry");
    const when = new Date().toLocaleTimeString();
    item.append(el("p", `${when} · ${CredenceWindow.label(origin)} · ${action.replace(/_/g, " ")}`, "cw-meta"));
    if (action === "resolve_context") {
      const disclosed = Object.entries(answer.disclosed || {});
      item.append(el("p", disclosed.length ? `Shared: ${disclosed.map(([id, d]) => `${plainClaim(id, d.value)}${d.provenance === "inferred" ? " (a guess)" : ""}`).join("; ")}. Keep: ${CredenceWindow.keep(disclosed[0][1].retention_term)}.` : "Shared nothing.", "cw-shared"));
      const withheld = answer.withheld || [];
      if (withheld.length) item.append(el("p", `Not told: ${withheld.map(w => `${w.claim_id.split(".").slice(1).join(" ").replace(/_/g, " ")} (${REASON_TEXT[w.reason] || w.reason})`).join(", ")}`, "cw-withheld"));
      if (answer.no_answer?.length) item.append(el("p", `Not answered (the site cannot tell whether you hold them): ${answer.no_answer.join(", ")}`, "cw-withheld"));
      if (answer.local_filter?.allowed) item.append(el("p", `Filtered the menu here: ${answer.local_filter.allowed.length} items pass, ${answer.local_filter.excluded.length} excluded. Your constraints were not sent.`, "cw-local"));
    } else if (action === "authorize_purchase") {
      const text = answer.decision === "allow" ? `Authorized $${answer.total.toFixed(2)} inside your $${answer.ceiling} grant: ${answer.authorization}. No question needed.`
        : answer.decision === "escalate" ? `$${answer.total.toFixed(2)} is over your $${answer.ceiling} ceiling. Your decision is needed.`
          : `Refused: ${answer.explanation || answer.reason}`;
      item.append(el("p", text, answer.decision === "allow" ? "cw-shared" : "cw-withheld"));
    } else if (action === "note_interaction") {
      const seen = answer.observed || [];
      item.append(el("p", answer.ok === false ? `Ignored: ${answer.reason}` : seen.length ? `Noticed: ${seen.map(o => `${plainClaim(o.claim_id, o.value)}${o.created ? " (a new guess, in your inbox)" : ""}`).join(", ")}. Not shared until you confirm.` : (answer.note || "Nothing new to learn."), "cw-local"));
    } else if (action === "ask_steward") {
      item.append(el("p", answer.ok === false ? `Refused: ${answer.reason}` : `Answered ${answer.answers.length} yes/no question${answer.answers.length === 1 ? "" : "s"}: ${answer.answers.map(a => `${a.context}: ${a.answer}`).join(", ")}. Nothing else was sent.`, "cw-local"));
    } else if (action === "consent_decided") {
      item.append(el("p", answer.decision === "no" ? "You said no." : answer.decision === "once" ? "You allowed it once." : "You allowed it for 90 days.", "cw-shared"));
    } else if (action === "escalation_decided") {
      item.append(el("p", answer.authorization ? `You approved: ${answer.authorization}.` : "You declined. Nothing was authorized.", "cw-shared"));
    } else {
      item.append(el("p", answer.ok === false ? `Refused: ${answer.reason}` : `${(answer.results || []).filter(r => r.pass).length} pass, ${(answer.results || []).filter(r => !r.pass).length} fail.`, "cw-shared"));
    }
    CredenceWindow.list.append(item);
    item.scrollIntoView({ block: "nearest" });
    CredenceWindow.refreshSense();
  }

  /**
   * Ask whether to allow an agent the first time it asks.
   *
   * :param consent: {label, purpose}.
   * :param already: What it gets anyway (facts any trusted agent may use).
   * :return: A promise of "once", "always" or "no".
   */
  static askConsent(consent, already = {}) {
    return new Promise(resolve => {
      const card = el("section", "", "escalation-card consent-card");
      card.setAttribute("role", "group");
      card.setAttribute("aria-labelledby", "consent-title");
      const title = el("h2", `Allow ${consent.label}'s agent?`);
      title.id = "consent-title";
      title.tabIndex = -1;
      const words = { food_ordering: "how you eat and where to deliver, to suggest food", fashion_shopping: "your sizes, trip and interests, to suggest clothes", travel_booking: "your home city, trip and interests, to plan travel", general: "your sizes and interests" };
      const why = el("p", `It wants to know ${words[consent.purpose] || "about you"}. It may keep what it learns for this transaction only. Allergies and budgets never leave: Credence checks them for it.`);
      const anyway = Object.keys(already || {});
      const note = anyway.length ? el("p", `It already gets what you marked for any trusted agent (${anyway.length} fact${anyway.length > 1 ? "s" : ""}).`, "muted") : null;
      const buttons = el("div", "", "esc-buttons");
      const once = el("button", "Allow once");
      const always = el("button", "Allow for 90 days", "secondary");
      const no = el("button", "No", "danger");
      const done = choice => {
        for (const b of [once, always, no]) b.disabled = true;
        card.classList.add("decided");
        title.textContent = choice === "no" ? `Not allowed. ${consent.label} gets only what any trusted agent may use.` : choice === "once" ? "Allowed once." : "Allowed for 90 days. You can stop it any time.";
        resolve(choice);
      };
      once.addEventListener("click", () => done("once"));
      always.addEventListener("click", () => done("always"));
      no.addEventListener("click", () => done("no"));
      buttons.append(once, always, no);
      card.append(title, why, ...(note ? [note] : []), buttons);
      (CredenceWindow.list || document.body).append(card);
      window.focus();
      title.focus();
    });
  }

  /**
   * Ask the one question past a grant's edge.
   *
   * :param esc: The escalation: label, items, total, ceiling.
   * :return: A promise of "approve_once", "approve_and_raise" or "deny".
   */
  static askEscalation(esc) {
    return new Promise(resolve => {
      const card = el("section", "", "escalation-card");
      card.setAttribute("role", "group");
      card.setAttribute("aria-labelledby", "esc-title");
      const title = el("h2", `Approve $${esc.total.toFixed(2)} at ${esc.label}?`);
      title.id = "esc-title";
      title.tabIndex = -1;
      const lines = el("ul", "", "esc-items");
      for (const line of esc.items) lines.append(el("li", `${line.quantity} × ${line.name} — $${(line.price * line.quantity).toFixed(2)}`));
      const why = el("p", `Your standing grant lets ${esc.label} spend up to $${esc.ceiling} per order without asking. This order is past that edge, so only you can approve it.`);
      const buttons = el("div", "", "esc-buttons");
      const once = el("button", "Approve once");
      const raise = el("button", `Approve and raise ceiling to $${Math.ceil(esc.total)}`, "secondary");
      const deny = el("button", "Deny", "danger");
      const done = choice => {
        for (const b of [once, raise, deny]) b.disabled = true;
        card.classList.add("decided");
        title.textContent = choice === "deny" ? "Denied. Nothing was authorized." : `Approved (${choice === "approve_once" ? "once" : "ceiling raised"}).`;
        resolve(choice);
      };
      once.addEventListener("click", () => done("approve_once"));
      raise.addEventListener("click", () => done("approve_and_raise"));
      deny.addEventListener("click", () => done("deny"));
      buttons.append(once, raise, deny);
      card.append(title, lines, why, buttons);
      (CredenceWindow.list || document.body).append(card);
      window.focus();
      title.focus();
    });
  }
}
