// The policy engine. Deterministic: the same state, request and time always give the
// same decisions. A model never makes or changes these decisions; at most it explains
// them afterwards.
//
// Checks run in the order SPEC.md gives: requester verification, grant coverage, claim
// sensitivity, claim freshness. Sealed and unknown claims are answered first, and alike:
// neither confirm nor deny.
import { effectiveClaims, expandIds } from "./claims.js";

/**
 * What each purpose asks for when the requester names no claims.
 */
export const PURPOSES = {
  food_ordering: ["dietary.*", "location.current", "location.delivery_instructions", "budget.food.order_ceiling"],
  fashion_shopping: ["sizing.*", "travel.destination", "travel.climate_mode", "interest.*"],
  travel_booking: ["location.home", "travel.destination", "travel.climate_mode", "budget.travel.trip_ceiling", "interest.*"],
  general: ["sizing.*", "interest.*"],
};

/**
 * Human-readable meaning of each reason code, for the page and the receipts.
 */
export const REASONS = {
  requester_unverified: "This site is not verified by your Credence, so it gets nothing.",
  no_grant: "This site has no delegation grant from you.",
  grant_revoked: "You revoked this site's grant.",
  grant_expired: "This site's grant has expired.",
  grant_used: "You allowed this agent once, and it has used that.",
  share_window_ended: "You set this fact to stop being shared after a date, and that date has passed.",
  namespace_not_granted: "This site's grant does not cover this kind of claim.",
  above_sensitivity_ceiling: "Above the sensitivity ceiling of this site's grant.",
  sealed_local_only: "Sealed: never sent as a value. Your Credence applies it locally, and the site cannot tell it exists.",
  decayed: "Past its freshness date. It waits in your inbox for you to re-confirm.",
  layer_inactive: "Its context layer is off.",
  claim_revoked: "You retired this claim.",
  not_found: "Your Credence holds no such claim.",
  unconfirmed_observation: "Learned from your browsing and not yet confirmed by you, so it stays home.",
  lever_blocked: "You switched this claim off for this site or purpose.",
  paused: "You paused all sharing (go dark).",
  over_ceiling: "The amount is over this grant's spending ceiling.",
  pending_approval: "Waiting for your decision on the escalation.",
};

/**
 * What a peer sees for a sealed claim and for a claim that does not exist. One fixed
 * text, so the two cannot be told apart (neither confirm nor deny).
 */
export const NO_ANSWER_NOTE = "No answer for these ids. Credence neither confirms nor denies that it holds them.";

export const SENSITIVITY_RANK = { open: 0, scoped: 1, sealed: 2 };

/**
 * The default policy tree: the user's global terms at the root, one branch per category
 * of site. A site's own grant (a leaf) may only narrow its branch, and a branch only its
 * root. Field names follow AP2's Intent Mandate where one exists (ceilings, expiry).
 */
export const DEFAULT_TREE = {
  root: { label: "All sites", namespaces: ["dietary", "sizing", "budget", "location", "travel", "interest"], max_sensitivity: "scoped", budget_ceiling: 1000, retention: "days:365" },
  categories: {
    food: { label: "Food sites", namespaces: ["dietary", "location", "budget"], max_sensitivity: "scoped", budget_ceiling: 100, retention: "days:30" },
    fashion: { label: "Fashion sites", namespaces: ["sizing", "travel", "budget", "interest"], max_sensitivity: "scoped", budget_ceiling: 300, retention: "days:30" },
    travel: { label: "Travel sites", namespaces: ["location", "budget", "travel", "interest"], max_sensitivity: "scoped", budget_ceiling: 1000, retention: "days:30" },
    wrapped: { label: "Wrapped plain sites", namespaces: ["dietary"], max_sensitivity: "scoped", budget_ceiling: 50, retention: "transaction_only" },
  },
};

/**
 * How long a retention term lets a recipient keep what it learned, in days.
 *
 * :param term: "transaction_only" or "days:N".
 * :return: Days (0 for transaction_only), or NaN when the term is not valid.
 */
export function retentionDays(term) {
  if (term === "transaction_only") return 0;
  const m = /^days:(\d{1,4})$/.exec(String(term || ""));
  return m ? Number(m[1]) : NaN;
}

/**
 * The shorter of two retention terms.
 *
 * :param a: A term.
 * :param b: A term.
 * :return: The more restrictive one.
 */
export function shorterRetention(a, b) {
  if (!a) return b;
  if (!b) return a;
  return retentionDays(a) <= retentionDays(b) ? a : b;
}

/**
 * Words for a retention term.
 *
 * :param term: A term.
 * :return: Text such as "this transaction only" or "30 days".
 */
export function retentionText(term) {
  const days = retentionDays(term);
  if (days === 0) return "this transaction only";
  return Number.isFinite(days) ? `${days} days` : "unknown";
}

/**
 * Find the grant for an origin.
 *
 * :param state: The Credence state.
 * :param origin: The requester origin.
 * :return: The grant, or null.
 */
export function grantFor(state, origin) {
  return state.grants.find(g => g.grantee_origin === origin) || null;
}

/**
 * The tree nodes above a grant: the root, then its category's branch when there is one.
 *
 * :param state: The Credence state.
 * :param grant: A leaf grant.
 * :return: [{level, label, ...terms}].
 */
export function ancestors(state, grant) {
  const tree = state.grant_tree || DEFAULT_TREE;
  const path = [{ level: "root", ...tree.root }];
  const branch = grant && tree.categories?.[grant.role];
  if (branch) path.push({ level: "category", category: grant.role, ...branch });
  return path;
}

/**
 * The terms that actually apply to a grant: walk root, branch and leaf, and keep the most
 * restrictive of each term.
 *
 * :param state: The Credence state.
 * :param grant: A leaf grant.
 * :return: {namespaces, budget_ceiling, retention, max_sensitivity, expires_at, path}.
 */
export function effectiveGrant(state, grant) {
  const nodes = [...ancestors(state, grant), { level: "site", label: grant.label, ...grant }];
  let namespaces = null;
  let ceiling = Infinity;
  let retention = null;
  let maxSens = "scoped";
  let expires = null;
  for (const n of nodes) {
    if (Array.isArray(n.namespaces)) namespaces = namespaces ? namespaces.filter(x => n.namespaces.includes(x)) : [...n.namespaces];
    if (typeof n.budget_ceiling === "number") ceiling = Math.min(ceiling, n.budget_ceiling);
    if (n.retention) retention = shorterRetention(retention, n.retention);
    if (n.max_sensitivity && SENSITIVITY_RANK[n.max_sensitivity] < SENSITIVITY_RANK[maxSens]) maxSens = n.max_sensitivity;
    if (n.expires_at && (!expires || Date.parse(n.expires_at) < Date.parse(expires))) expires = n.expires_at;
  }
  return {
    namespaces: namespaces || [],
    budget_ceiling: Number.isFinite(ceiling) ? ceiling : 0,
    retention: retention || "transaction_only",
    max_sensitivity: maxSens,
    expires_at: expires,
    path: nodes.map(n => n.label || n.level),
  };
}

/**
 * Why a proposed grant would widen its parent, if it would.
 *
 * :param state: The Credence state.
 * :param grant: The proposed leaf grant (role, namespaces, budget_ceiling, retention).
 * :return: null when it only narrows, or {reason, field}.
 */
export function wideningProblem(state, grant) {
  const parent = effectiveGrant(state, { role: grant.role, label: "parent" });
  const extra = (grant.namespaces || []).filter(n => !parent.namespaces.includes(n));
  const where = parent.path[parent.path.length - 2] || "your global terms";
  if (extra.length) return { reason: `A site's grant can only narrow ${where}, which does not allow: ${extra.join(", ")}.`, field: "namespaces" };
  if (Number(grant.budget_ceiling) > parent.budget_ceiling) return { reason: `A site's grant can only narrow ${where}, whose ceiling is $${parent.budget_ceiling}.`, field: "budget_ceiling" };
  if (grant.retention && retentionDays(grant.retention) > retentionDays(parent.retention)) return { reason: `A site's grant can only narrow ${where}, which allows keeping claims for ${retentionText(parent.retention)}.`, field: "retention" };
  return null;
}

/**
 * Whether a grant can be used now, and if not, why.
 *
 * :param grant: A grant, or null.
 * :param now: A Date.
 * :return: null when usable, or a reason code.
 */
export function grantProblem(grant, now) {
  if (!grant) return "no_grant";
  if (grant.status === "revoked") return "grant_revoked";
  if (grant.status === "used") return "grant_used";
  if (grant.status === "expired" || Date.parse(grant.expires_at) <= now.getTime()) return "grant_expired";
  return null;
}

/**
 * Whether the requester is verified: a seed merchant, or a wrapped site whose trust
 * verdict the user approved.
 *
 * :param state: The Credence state.
 * :param origin: The requester origin.
 * :return: True when verified.
 */
export function isVerified(state, origin) {
  return Boolean(origin && state.verified_origins && state.verified_origins[origin]);
}

/**
 * The user's lever that applies to one claim, site and purpose. A block beats an allow.
 *
 * :param state: The Credence state.
 * :param claimId: The claim.
 * :param origin: The site.
 * :param purpose: The purpose.
 * :return: "block", "allow" or null.
 */
export function leverFor(state, claimId, origin, purpose) {
  const rules = (state.levers?.rules || []).filter(r =>
    (r.claim_id === "*" || r.claim_id === claimId) && (r.origin === "*" || r.origin === origin) && (r.purpose === "*" || r.purpose === purpose));
  if (rules.some(r => r.effect === "block")) return "block";
  if (rules.some(r => r.effect === "allow")) return "allow";
  return null;
}

/**
 * The willed disclosures waiting for one site and purpose: unused and unexpired.
 *
 * :param state: The Credence state.
 * :param origin: The site.
 * :param purpose: The purpose.
 * :param now: A Date.
 * :return: The matching willed disclosures.
 */
export function pendingWilled(state, origin, purpose, now) {
  return (state.willed || []).filter(w => w.origin === origin && w.purpose === purpose && !w.used_at && Date.parse(w.expires_at) > now.getTime());
}

/**
 * The envelope a disclosed claim travels in: never a bare value.
 *
 * :param claim: The claim view.
 * :param retention: The retention term the recipient accepted.
 * :return: {value, provenance, confidence, confirmed_at, retention_term}.
 */
export function envelope(claim, retention) {
  return { value: claim.value, provenance: claim.provenance, confidence: claim.confidence, confirmed_at: claim.confirmed_at, retention_term: retention };
}

/**
 * Decide, claim by claim, what a requester may learn.
 *
 * Sealed claims and unknown ids both get "no_answer", and the peer-facing answer lists
 * them the same way: only ids the requester named itself (or that its purpose names
 * publicly) are echoed, so a wildcard never reveals that a sealed claim exists.
 *
 * :param state: The Credence state.
 * :param request: {requester_origin, claim_ids?, purpose, transaction?: {amount, category}}.
 * :param now: A Date.
 * :return: {requester_origin, verified, purpose, decisions, transaction, disclosed, retention, willed_used}.
 */
export function resolveContext(state, request, now) {
  const origin = request.requester_origin;
  const purpose = request.purpose || "general";
  const views = effectiveClaims(state, now);
  const asked = request.claim_ids && request.claim_ids.length ? request.claim_ids : (PURPOSES[purpose] || PURPOSES.general);
  const named = new Set(asked.filter(id => !id.endsWith(".*")));
  const verified = isVerified(state, origin);
  const paused = Boolean(state.levers?.paused);
  const willed = verified && !paused ? pendingWilled(state, origin, purpose, now) : [];
  const ids = expandIds([...asked, ...willed.map(w => w.claim_id)], views);
  const grant = grantFor(state, origin);
  const problem = grantProblem(grant, now);
  const terms = grant && !problem ? effectiveGrant(state, grant) : null;
  const retention = terms ? terms.retention : "transaction_only";
  let transaction = null;
  if (request.transaction && typeof request.transaction.amount === "number") {
    transaction = transactionDecision(state, origin, request.transaction, now);
  }
  const willedUsed = [];
  const decisions = ids.map(id => {
    const claim = views.find(v => v.id === id);
    // Sealed or absent: the same answer, so possession itself does not leak.
    if (!claim) return { claim_id: id, decision: "no_answer", reason: "not_found", listed: named.has(id) };
    if (claim.sensitivity === "sealed") return { claim_id: id, decision: "no_answer", reason: "sealed_local_only", listed: named.has(id), sealed: true };
    // 1. Requester verification, and the user's global pause.
    if (!verified) return { claim_id: id, decision: "withhold", reason: "requester_unverified" };
    if (paused) return { claim_id: id, decision: "withhold", reason: "paused" };
    // A transaction past the grant's edge stops every disclosure until the user decides.
    if (transaction && transaction.decision === "escalate") return { claim_id: id, decision: "escalate", reason: "pending_approval" };
    // The user's own hand: a willed, one-shot disclosure of this claim to this site.
    const will = willed.find(w => w.claim_id === id);
    if (will && claim.status === "active") {
      willedUsed.push(will.id);
      return { claim_id: id, decision: "disclose", willed: will.id, envelope: envelope(claim, "transaction_only"), value: claim.value };
    }
    // The user's levers.
    const lever = leverFor(state, id, origin, purpose);
    if (lever === "block") return { claim_id: id, decision: "withhold", reason: "lever_blocked" };
    // 2. Grant coverage (open claims need no grant), walking the policy tree.
    if (claim.sensitivity !== "open") {
      if (problem) return { claim_id: id, decision: "withhold", reason: problem };
      if (!terms.namespaces.includes(claim.namespace)) return { claim_id: id, decision: "withhold", reason: "namespace_not_granted" };
      // 3. Sensitivity against the grant's ceiling.
      if (SENSITIVITY_RANK[claim.sensitivity] > SENSITIVITY_RANK[terms.max_sensitivity]) return { claim_id: id, decision: "withhold", reason: "above_sensitivity_ceiling" };
    }
    // 4. Freshness and status.
    if (claim.status === "decayed") return { claim_id: id, decision: "withhold", reason: "decayed" };
    if (claim.status === "inactive") return { claim_id: id, decision: "withhold", reason: "layer_inactive" };
    if (claim.status === "revoked") return { claim_id: id, decision: "withhold", reason: "claim_revoked" };
    // The time limit set on the fact itself, whoever asks.
    if (claim.share_until && Date.parse(claim.share_until) <= now.getTime()) return { claim_id: id, decision: "withhold", reason: "share_window_ended" };
    // 5. Governed learning: an observation stays home until the user confirms or levers it.
    if (claim.source === "observed" && claim.provenance === "inferred" && lever !== "allow") return { claim_id: id, decision: "withhold", reason: "unconfirmed_observation" };
    return { claim_id: id, decision: "disclose", envelope: envelope(claim, retention), value: claim.value };
  });
  const disclosed = decisions.filter(d => d.decision === "disclose").map(d => d.claim_id);
  return { requester_origin: origin, verified, purpose, decisions, transaction, disclosed, retention, willed_used: willedUsed };
}

/**
 * Decide a spend against the requester's grant, with the ceiling the policy tree allows.
 *
 * :param state: The Credence state.
 * :param origin: The requester origin.
 * :param tx: {amount, category}.
 * :param now: A Date.
 * :return: {decision: "allow"|"escalate"|"deny", reason?, amount, ceiling, currency}.
 */
export function transactionDecision(state, origin, tx, now) {
  const grant = grantFor(state, origin);
  if (!isVerified(state, origin)) return { decision: "deny", reason: "requester_unverified", amount: tx.amount };
  if (state.levers?.paused) return { decision: "deny", reason: "paused", amount: tx.amount };
  const problem = grantProblem(grant, now);
  if (problem) return { decision: "deny", reason: problem, amount: tx.amount };
  const terms = effectiveGrant(state, grant);
  const base = { amount: round(tx.amount), ceiling: terms.budget_ceiling, currency: grant.currency || "USD", retention: terms.retention };
  if (tx.amount > terms.budget_ceiling) return { decision: "escalate", reason: "over_ceiling", ...base };
  return { decision: "allow", ...base };
}

/**
 * Round money to cents.
 *
 * :param n: An amount.
 * :return: The rounded amount.
 */
export function round(n) {
  return Math.round(Number(n) * 100) / 100;
}

/**
 * Filter catalog items against the user's dietary constraints, locally. The constraints,
 * sealed allergies included, never leave this function: each item gets only pass or fail.
 *
 * :param state: The Credence state.
 * :param items: Catalog items with id, tags, contains and ingredients.
 * :param now: A Date.
 * :return: {results: [{id, pass, reason_code}], applied: [claim ids, for the user's own receipt]}.
 */
export function checkItems(state, items, now) {
  const constraints = effectiveClaims(state, now).filter(c => c.namespace === "dietary" && c.status === "active");
  const applied = constraints.map(c => c.id);
  const results = items.map(item => {
    const failed = constraints.filter(c => violates(c, item));
    return { id: String(item.id), pass: failed.length === 0, reason_code: failed.length ? "fails_your_constraints" : null, _failed: failed.map(c => c.id) };
  });
  return { results, applied };
}

/**
 * Whether one item breaks one dietary claim.
 *
 * :param claim: A dietary claim.
 * :param item: A catalog item.
 * :return: True when it does.
 */
export function violates(claim, item) {
  const tags = (item.tags || []).map(t => String(t).toLowerCase());
  const contains = (item.contains || []).map(t => String(t).toLowerCase());
  if (claim.key === "pattern") {
    const pattern = String(claim.value).toLowerCase();
    if (pattern === "vegan") return !tags.includes("vegan");
    if (pattern === "vegetarian") return !(tags.includes("vegetarian") || tags.includes("vegan"));
    return false;
  }
  if (claim.key.startsWith("allergy.")) {
    const allergen = claim.key.slice("allergy.".length).toLowerCase();
    if (item.contains) return contains.includes(allergen);
    return (item.ingredients || []).some(i => new RegExp(`\\b${allergen}\\b`, "i").test(i) && !/-free/i.test(i));
  }
  return false;
}
