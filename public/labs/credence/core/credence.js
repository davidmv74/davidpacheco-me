// Credence: the user's claim store, grants, policy decisions, receipts and drift inbox,
// over one JSON state kept in browser storage.
//
// The page, the page's site actions, the action bridge that other sites call, and the
// escalation window all use this one class, so they follow one set of rules.
import { clone } from "./canonical.js";
import { DAY_MS, effectiveClaims, checkClaim, travelActive } from "./claims.js";
import { resolveContext, checkItems, transactionDecision, grantFor, grantProblem, isVerified, round, violates, REASONS, PURPOSES, DEFAULT_TREE, NO_ANSWER_NOTE, effectiveGrant, wideningProblem, retentionDays, retentionText } from "./policy.js";
import { makeEntry, verifyLog, generateSigningKey, keyFingerprint } from "./receipts.js";
import { wrappedView } from "./trust.js";

export const STORAGE_KEY = "credence.state.v1";
export const CONTRACT = "credence-context/v1.2";

/** How long a willed disclosure waits to be used, at most. */
export const WILLED_TTL_MS = 10 * 60 * 1000;

/** What a merchant category tells Credence about sizes: catalog category -> sizing claim. */
const SIZE_CLAIMS = { footwear: "sizing.shoe", shirt: "sizing.shirt", "base-layer": "sizing.shirt", outerwear: "sizing.jacket" };

/** Food tags that restate a dietary pattern rather than add a preference. */
const PATTERN_TAGS = ["vegan", "vegetarian"];

/**
 * The Credence state machine. Every change goes through mutate(), which re-reads the
 * stored state, applies the change and writes it back, retrying if another window wrote
 * in between (the page and a merchant's bridge frame can both write).
 */
export class Credence {
  /**
   * :param storage: A Storage-like object with getItem and setItem.
   * :param options: {config, seed, fetchJson, clock}. config has the merchant origins,
   *   seed is seeds/claims.json, fetchJson(url) reads a catalog, clock() gives real time.
   */
  constructor(storage, options = {}) {
    this.storage = storage;
    this.config = options.config || { merchants: {} };
    this.seedData = options.seed || null;
    // A real visitor starts with an empty store; the seed persona is an example they can open.
    this.startEmpty = Boolean(options.startEmpty);
    this.fetchJson = options.fetchJson || (async url => { const r = await fetch(url); if (!r.ok) throw new Error(`${url} answered ${r.status}`); return r.json(); });
    this.clock = options.clock || (() => new Date());
  }

  /**
   * Read the stored state, seeding it on first use.
   *
   * :return: A promise of the state.
   */
  async load() {
    const raw = await this.storage.getItem(STORAGE_KEY);
    if (raw) {
      let state;
      try {
        state = migrate(JSON.parse(raw));
      } catch {
        state = null;
      }
      if (state) {
        // Interests joined the taxonomy later: let the shopping branches of a visitor's own tree cover them.
        if (state.ask_first) for (const node of [state.grant_tree?.root, state.grant_tree?.categories?.fashion, state.grant_tree?.categories?.travel]) if (node && !node.namespaces.includes("interest")) node.namespaces.push("interest");
        if (addPartners(state, this.config.partners, this.clock().toISOString(), { grants: !state.ask_first })) {
          state.rev = (state.rev || 0) + 1;
          await this.storage.setItem(STORAGE_KEY, JSON.stringify(state));
        }
        return state;
      }
      // A broken store is replaced by a fresh seed below, rather than failing open.
    }
    const state = await this.freshState();
    await this.storage.setItem(STORAGE_KEY, JSON.stringify(state));
    return state;
  }

  /**
   * The time Credence reasons with: real time plus the demo clock offset.
   *
   * :param state: The state, which holds the offset.
   * :return: A Date.
   */
  now(state) {
    return new Date(this.clock().getTime() + (state.clock_offset_days || 0) * DAY_MS);
  }

  /**
   * Build a fresh state from the seed: claims stamped as confirmed now, the seed grants
   * pointed at this deployment's merchant origins, and a new signing key.
   *
   * :return: A promise of the state.
   */
  async freshState(example = !this.startEmpty) {
    const seed = clone(this.seedData || { claims: [], grants: [], persona: {} });
    if (!example) {
      seed.claims = [];
      seed.persona = { display_name: "You", example: false };
    }
    const nowIso = this.clock().toISOString();
    const merchants = this.config.merchants || {};
    const byRole = {};
    for (const [role, m] of Object.entries(merchants)) byRole[role] = m;
    const claims = seed.claims.map(c => {
      const { _note, ...rest } = c;
      return { ...rest, confirmed_at: nowIso };
    });
    const grants = [];
    const verified = {};
    for (const [role, m] of Object.entries(byRole)) {
      verified[m.origin] = { label: m.label, kind: "seed", role };
      const seedGrant = seed.grants.find(g => g.role === role) || seed.grants[["food", "fashion", "travel"].indexOf(role)];
      if (example && seedGrant && role !== "legacy") {
        grants.push({
          id: `grant-${role}`,
          role,
          label: m.label,
          grantee_origin: m.origin,
          catalog_url: m.catalog_url,
          namespaces: seedGrant.namespaces,
          budget_ceiling: seedGrant.budget_ceiling,
          currency: seedGrant.currency || "USD",
          retention: seedGrant.retention || "transaction_only",
          expires_at: seedGrant.expires_at,
          status: "active",
          created_at: nowIso,
        });
      }
    }
    delete verified[merchants.legacy?.origin];
    addPartners({ verified_origins: verified, grants }, this.config.partners, nowIso, { grants: example });
    return {
      version: 2,
      rev: 0,
      persona: seed.persona || {},
      // A visitor's own Credence allows no agent until the visitor says so.
      ask_first: !example,
      consents: [],
      unanswered: {},
      claims,
      grants,
      grant_tree: clone(DEFAULT_TREE),
      levers: { paused: false, rules: [] },
      willed: [],
      layers: { travel: { active: false } },
      verified_origins: verified,
      observations: {},
      flags: [],
      escalations: [],
      authorizations: [],
      wrapped: {},
      clock_offset_days: 0,
      receipts: [],
      key: await generateSigningKey(),
    };
  }

  /**
   * Apply a change atomically: re-read, change, write, retrying when another writer got
   * in between.
   *
   * :param change: async (state, now) => result. It may change state and call
   *   this.receipt(state, ...).
   * :return: A promise of the change's result.
   */
  async mutate(change) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const state = await this.load();
      const rev = state.rev || 0;
      const result = await change(state, this.now(state));
      const latest = JSON.parse((await this.storage.getItem(STORAGE_KEY)) || "{}");
      if ((latest.rev || 0) !== rev) continue;
      state.rev = rev + 1;
      await this.storage.setItem(STORAGE_KEY, JSON.stringify(state));
      return result;
    }
    throw new Error("Credence storage is busy; nothing was changed. Try again.");
  }

  /**
   * Append a signed receipt to the state's log.
   *
   * :param state: The state being changed.
   * :param fields: The receipt fields.
   * :param now: The time to stamp.
   * :return: A promise of the entry.
   */
  async receipt(state, fields, now) {
    const entry = await makeEntry(state.receipts, fields, state.key, now);
    state.receipts.push(entry);
    return entry;
  }

  /**
   * Label of an origin, for receipts and the page.
   *
   * :param state: The state.
   * :param origin: An origin.
   * :return: The label, or the host.
   */
  labelOf(state, origin) {
    const known = state.verified_origins?.[origin];
    if (known) return known.label;
    try { return new URL(origin).host; } catch { return String(origin || "unknown"); }
  }

  // ---------------------------------------------------------------- peer-facing

  /**
   * Answer a peer's context request: policy decisions per claim, plus, for food, the local
   * filter over the peer's own catalog. Writes receipts for both.
   *
   * :param origin: The requester origin, as the browser reported it (not as claimed).
   * :param request: {purpose, claim_ids?, catalog_url?}.
   * :return: A promise of the peer-facing answer.
   */
  async resolveForPeer(origin, request) {
    return this.mutate(async (state, now) => {
      const result = resolveContext(state, { requester_origin: origin, purpose: request.purpose, claim_ids: request.claim_ids }, now);
      const disclosedDecisions = result.decisions.filter(d => d.decision === "disclose");
      // The receipt keeps the true internal decisions; the wire answer below does not.
      await this.receipt(state, {
        actor_origin: origin,
        action: request.action || "resolve_context",
        purpose: result.purpose,
        claims_disclosed: disclosedDecisions.map(d => ({ claim_id: d.claim_id, ...d.envelope })),
        retention_term: disclosedDecisions.length ? result.retention : null,
        decision: summarize(result.decisions),
        details: { verified: result.verified, decisions: result.decisions.map(({ value, envelope, listed, ...d }) => d), ...(request.note ? { note: request.note } : {}) },
      }, now);
      for (const id of result.willed_used) {
        const will = state.willed.find(w => w.id === id);
        will.used_at = now.toISOString();
        await this.receipt(state, {
          actor_origin: origin, action: "willed_disclosure", purpose: result.purpose,
          claims_disclosed: disclosedDecisions.filter(d => d.willed === id).map(d => ({ claim_id: d.claim_id, ...d.envelope })),
          retention_term: "transaction_only", decision: "willed: used once, now spent", details: { willed_id: id },
        }, now);
      }
      noteUnanswered(state, result.decisions, state.verified_origins?.[origin]?.label || origin, now);
      const consent = state.ask_first && result.verified && !state.levers?.paused && grantProblem(grantFor(state, origin), now) === "no_grant"
        ? requestConsent(state, origin, result.purpose, now) : null;
      const used = grantFor(state, origin);
      if (used?.single_use && used.status === "active" && disclosedDecisions.length) {
        used.status = "used";
        used.used_at = now.toISOString();
      }
      const noAnswer = result.decisions.filter(d => d.decision === "no_answer" && d.listed).map(d => d.claim_id);
      const answer = {
        ok: true,
        contract: CONTRACT,
        credence: "Policy decisions made by deterministic code in the user's Credence. Withheld claims are not sent.",
        requester: origin,
        verified: result.verified,
        purpose: result.purpose,
        // Every disclosed claim travels as an envelope, never as a bare value.
        disclosed: Object.fromEntries(disclosedDecisions.map(d => [d.claim_id, d.envelope])),
        withheld: result.decisions.filter(d => d.decision === "withhold" || d.decision === "escalate").map(d => ({ claim_id: d.claim_id, reason: d.reason })),
        // Sealed and unknown ids look exactly alike here: neither confirm nor deny.
        no_answer: noAnswer,
        no_answer_note: NO_ANSWER_NOTE,
        retention_term: result.retention,
        ...(consent ? { consent: { status: consent.status, id: consent.id, label: consent.label, purpose: consent.purpose, note: consent.status === "declined" ? "The user said no to sharing with you. Do not ask again in this session." : "The user has not allowed you yet. Credence is asking them now; ask again after they decide." } } : {}),
      };
      const grant = grantFor(state, origin);
      const catalogUrl = request.catalog_url || grant?.catalog_url;
      const live = grant && !grantProblem(grant, now) && !state.levers?.paused;
      if (result.verified && catalogUrl && result.purpose === "food_ordering" && live) {
        answer.local_filter = await this.localFilter(state, origin, catalogUrl, now);
      }
      if (live) {
        const terms = effectiveGrant(state, grant);
        answer.standing_authority = { spend_ceiling: terms.budget_ceiling, currency: grant.currency, retention_term: terms.retention, note: `Orders at or under the ceiling are authorized without asking the user. Ask Credence to authorize each order. Keep what you learned for ${retentionText(terms.retention)}.` };
      }
      return answer;
    });
  }

  /**
   * Decide what Credence's own assistant may tell a partner site (a challenge site that
   * Credence calls), under the partner's grant. Runs the same policy engine as a peer
   * request and writes a receipt naming the partner. Sealed claims never appear here: the
   * assistant gets one fixed sentence about private checks, whatever the user holds.
   *
   * :param origin: The partner's origin, from config.partners.
   * :param purpose: The purpose, such as food_ordering.
   * :return: A promise of {ok, partner, share_text, shared, retention_term}.
   */
  async shareWithPartner(origin, purpose) {
    const partner = Object.values(this.config.partners || {}).find(p => p.origin === origin);
    if (!partner) return { ok: false, reason: "That site is not one of Credence's partner sites." };
    if (!partner.namespaces) return { ok: true, partner: partner.label, share_text: "The visitor's Credence shares nothing with this site.", shared: [], withheld: [], retention_term: null, note: "This partner gets no claims. Never send it a budget or cap." };
    const answer = await this.resolveForPeer(origin, { purpose: purpose || partner.purpose, action: "share_with_partner" });
    const shared = Object.entries(answer.disclosed).map(([id, env]) => ({ claim_id: id, value: env.value, provenance: env.provenance }));
    const keep = retentionText(answer.retention_term);
    const facts = shared.map(s => `${plainClaim(s.claim_id, s.value)}${s.provenance === "inferred" ? " (a guess, not confirmed)" : ""}`);
    const keepShort = answer.retention_term === "transaction_only" ? "this request only" : keep;
    const share_text = `Visitor's Credence (keep for ${keepShort}): ${facts.length ? facts.join("; ") : "nothing shared"}. Allergies are checked by Credence; list each dish's ingredients.`;
    const waiting = answer.consent?.status === "pending" ? ` The user hasn't allowed ${partner.label} yet: tell them a request is waiting on Credence's Overview (Allow once, Allow for 90 days, or No), then try again.` : answer.consent?.status === "declined" ? ` The user said no to ${partner.label}.` : "";
    return { ok: true, partner: partner.label, share_text, shared, withheld: answer.withheld, retention_term: answer.retention_term, ...(answer.consent ? { consent: answer.consent.status } : {}), note: `Put only share_text in the partner request. Nothing else about the user.${waiting}` };
  }

  /**
   * Answer a Steward-style ask (allergen_conflict, diet_fit, within_budget) from the claim
   * store. Each answer is yes, no, unknown or withheld, like Steward's own; the values and
   * the cap are never returned. Allergen checks need only a verified site (sealed claims
   * are applied here); diet and budget answers need a live grant covering them.
   *
   * :param origin: The caller origin, as the browser reported it.
   * :param ask: {questions: [{kind, values, amount?, currency?, context}], purpose?}.
   * :return: A promise of {ok, answers, reference} or {ok: false, reason}.
   */
  async askSteward(origin, ask) {
    return this.mutate(async (state, now) => {
      const questions = Array.isArray(ask?.questions) ? ask.questions.slice(0, 12) : [];
      if (!questions.length) return { ok: false, reason: "Ask at least one question." };
      if (!isVerified(state, origin)) {
        await this.receipt(state, { actor_origin: origin, action: "ask_steward", decision: "refused: requester_unverified" }, now);
        return { ok: false, reason: REASONS.requester_unverified };
      }
      if (state.levers?.paused) {
        await this.receipt(state, { actor_origin: origin, action: "ask_steward", decision: "refused: paused" }, now);
        return { ok: false, reason: REASONS.paused };
      }
      const grant = grantFor(state, origin);
      const live = grant && !grantProblem(grant, now) ? effectiveGrant(state, grant) : null;
      const claims = effectiveClaims(state, now).filter(c => c.status === "active");
      const answers = questions.map(q => stewardAnswer(q, claims, live));
      const entry = await this.receipt(state, {
        actor_origin: origin, action: "ask_steward", purpose: String(ask.purpose || "steward_ask").slice(0, 80), claims_disclosed: [],
        decision: answers.map(a => a.answer).join(", "),
        details: { kinds: questions.map(q => q.kind), contexts: questions.map(q => String(q.context || "").slice(0, 80)), used_locally: [...new Set(answers.flatMap(a => a._used))] },
      }, now);
      return { ok: true, reference: `credence-${entry.seq}`, answers: answers.map(({ _used, ...a }) => a), note: "Computed inside the user's Credence. Only yes, no, unknown or withheld leave it." };
    });
  }

  /**
   * Fetch a peer's whole catalog and filter it here against dietary claims, sealed ones
   * included. Only pass/fail leaves. Writes the user's own receipt with what was applied.
   *
   * :param state: The state being changed.
   * :param origin: The requester origin.
   * :param catalogUrl: The catalog, which must be on the requester's own origin.
   * :param now: A Date.
   * :return: A promise of {allowed, excluded, note}.
   */
  async localFilter(state, origin, catalogUrl, now) {
    const url = new URL(catalogUrl, origin);
    if (url.origin !== origin) return { ok: false, reason: "The catalog must be on the requesting site's own origin." };
    let catalog;
    try {
      catalog = await this.fetchJson(url.href);
    } catch (error) {
      return { ok: false, reason: `Could not read the catalog: ${error.message}` };
    }
    const items = Array.isArray(catalog.items) ? catalog.items : [];
    const { results, applied } = checkItems(state, items, now);
    await this.receipt(state, {
      actor_origin: origin,
      action: "local_filter",
      purpose: "food_ordering",
      claims_disclosed: [],
      decision: `${results.filter(r => r.pass).length} of ${results.length} items pass`,
      details: { catalog: url.href, applied_locally: applied, excluded: results.filter(r => !r.pass).map(r => ({ id: r.id, failed: r._failed })) },
    }, now);
    return {
      allowed: results.filter(r => r.pass).map(r => r.id),
      excluded: results.filter(r => !r.pass).map(r => ({ id: r.id, reason_code: r.reason_code })),
      note: "Filtered inside the user's Credence. The constraints themselves were not sent.",
    };
  }

  /**
   * Answer pass/fail for items a peer sends, without revealing the constraints.
   *
   * :param origin: The requester origin.
   * :param items: Items with id, tags, contains, ingredients.
   * :return: A promise of {ok, results}.
   */
  async checkItemsForPeer(origin, items) {
    return this.mutate(async (state, now) => {
      if (!isVerified(state, origin)) {
        await this.receipt(state, { actor_origin: origin, action: "check_item", decision: "refused: requester_unverified" }, now);
        return { ok: false, reason: REASONS.requester_unverified };
      }
      if (state.levers?.paused) {
        await this.receipt(state, { actor_origin: origin, action: "check_item", decision: "refused: paused" }, now);
        return { ok: false, reason: REASONS.paused };
      }
      const { results, applied } = checkItems(state, items, now);
      await this.receipt(state, {
        actor_origin: origin, action: "check_item", purpose: "local_filter", claims_disclosed: [],
        decision: `${results.filter(r => r.pass).length} of ${results.length} items pass`,
        details: { applied_locally: applied, excluded: results.filter(r => !r.pass).map(r => ({ id: r.id, failed: r._failed })) },
      }, now);
      return { ok: true, results: results.map(({ _failed, ...r }) => r), note: "Pass or fail only. The constraints were applied inside the user's Credence and not sent." };
    });
  }

  /**
   * Authorize a purchase under the peer's grant. Prices come from the peer's own catalog,
   * read here, not from what the peer's agent says. Inside the grant: allowed silently and
   * receipted. Past its edge: an escalation the user must decide.
   *
   * :param origin: The requester origin.
   * :param request: {items: [{id, quantity, size?}], gift?}.
   * :return: A promise of {ok, decision, authorization?, escalation_id?, total, ceiling, reason?}.
   */
  async authorizeForPeer(origin, request) {
    return this.mutate(async (state, now) => {
      const grant = grantFor(state, origin);
      const priced = await this.price(origin, grant, request.items || []);
      if (!priced.ok) {
        await this.receipt(state, { actor_origin: origin, action: "authorize_purchase", decision: `refused: ${priced.reason}` }, now);
        return { ok: false, decision: "deny", reason: priced.reason };
      }
      const tx = transactionDecision(state, origin, { amount: priced.total, category: grant?.role }, now);
      const details = { items: priced.lines, total: priced.total, gift: Boolean(request.gift), ceiling: tx.ceiling };
      if (tx.decision === "deny") {
        await this.receipt(state, { actor_origin: origin, action: "authorize_purchase", purpose: "purchase", decision: `deny: ${tx.reason}`, details }, now);
        return { ok: true, decision: "deny", reason: tx.reason, explanation: REASONS[tx.reason], total: priced.total };
      }
      if (tx.decision === "escalate") {
        const escalation = { id: `esc-${state.receipts.length + 1}-${Math.floor(now.getTime() / 1000).toString(36)}`, origin, label: this.labelOf(state, origin), items: priced.lines, total: priced.total, ceiling: tx.ceiling, currency: tx.currency, gift: Boolean(request.gift), status: "pending", created_at: now.toISOString() };
        state.escalations.push(escalation);
        await this.receipt(state, { actor_origin: origin, action: "escalation_opened", purpose: "purchase", decision: "escalate: over_ceiling", details: { ...details, escalation_id: escalation.id } }, now);
        return { ok: true, decision: "escalate", reason: "over_ceiling", explanation: `The total ${money(priced.total)} is over the ${money(tx.ceiling)} ceiling the user set for this site. Only the user can approve it: call request_approval with this escalation_id.`, escalation_id: escalation.id, total: priced.total, ceiling: tx.ceiling };
      }
      const auth = await this.issueAuthorization(state, origin, priced, request, now, "within_grant");
      return { ok: true, decision: "allow", authorization: auth.code, total: priced.total, ceiling: tx.ceiling, note: "Inside the user's standing grant: no question was needed. Give this authorization code to the order." };
    });
  }

  /**
   * Record an authorization, its receipt, and what the order tells drift detection.
   *
   * :param state: The state being changed.
   * :param origin: The merchant origin.
   * :param priced: {lines, total}.
   * :param request: The original request (gift flag).
   * :param now: A Date.
   * :param basis: "within_grant" or "user_approved".
   * :return: A promise of the authorization record.
   */
  async issueAuthorization(state, origin, priced, request, now, basis) {
    const entry = await this.receipt(state, {
      actor_origin: origin, action: "grant_use", purpose: "purchase", claims_disclosed: [],
      decision: `allow: ${basis}`,
      details: { items: priced.lines, total: priced.total, gift: Boolean(request.gift) },
    }, now);
    const auth = { code: `CRD-${entry.hash.slice(0, 8).toUpperCase()}`, origin, total: priced.total, items: priced.lines, basis, receipt_seq: entry.seq, ts: now.toISOString() };
    state.authorizations.push(auth);
    await this.observe(state, origin, priced.lines, Boolean(request.gift), now, "ordered");
    return auth;
  }

  /**
   * Price items from the merchant's own catalog.
   *
   * :param origin: The merchant origin.
   * :param grant: Its grant, which names the catalog.
   * :param items: [{id, quantity, size?}].
   * :return: A promise of {ok, lines, total} or {ok: false, reason}.
   */
  async price(origin, grant, items) {
    if (!grant || (!grant.catalog_url && !grant.catalog_inline)) return { ok: false, reason: "no_grant" };
    if (!items.length) return { ok: false, reason: "No items to authorize." };
    let catalog;
    if (grant.catalog_inline) catalog = { items: grant.catalog_inline };
    else try {
      const url = new URL(grant.catalog_url, origin);
      if (url.origin !== origin) return { ok: false, reason: "The grant's catalog is not on the merchant's origin." };
      catalog = await this.fetchJson(url.href);
    } catch (error) {
      return { ok: false, reason: `Could not read the merchant's catalog: ${error.message}` };
    }
    const lines = [];
    for (const item of items) {
      const found = (catalog.items || []).find(c => String(c.id) === String(item.id));
      if (!found) return { ok: false, reason: `Item ${item.id} is not in the merchant's catalog.` };
      const quantity = Math.max(1, Math.min(20, Number(item.quantity) || 1));
      lines.push({ id: found.id, name: found.name, quantity, price: found.price, size: item.size || null, category: found.category || null, tags: found.tags || null, contains: found.contains || null });
    }
    const total = round(lines.reduce((sum, l) => sum + l.price * l.quantity, 0));
    return { ok: true, lines, total };
  }

  /**
   * Learn from what the user does at a site, without editing any claim. A purchase that
   * contradicts a claim files a drift flag. A consistent observation of an inferred claim
   * counts toward a stated assumption. A preference Credence holds no claim for becomes a
   * new inferred claim at low confidence, which stays home until the user confirms it.
   *
   * :param state: The state being changed.
   * :param origin: The merchant origin.
   * :param lines: The priced lines (from the merchant's own catalog).
   * :param gift: Whether the order was marked as a gift.
   * :param now: A Date.
   * :param kind: "ordered" or "added_to_cart".
   * :return: A promise of the observations made: [{claim_id, value, created}].
   */
  async observe(state, origin, lines, gift, now, kind = "ordered") {
    const views = effectiveClaims(state, now);
    const pattern = views.find(c => c.id === "dietary.pattern" && c.status === "active");
    const made = [];
    for (const line of lines) {
      if (kind === "ordered" && pattern && line.tags && violates(pattern, line)) {
        const open = state.flags.find(f => f.kind === "contradiction" && f.claim_id === pattern.id && f.status === "open");
        if (!open) {
          const flag = { id: `flag-${state.flags.length + 1}`, kind: "contradiction", claim_id: pattern.id, claim_value: pattern.value, observed: `${line.name} (not ${pattern.value})`, origin, gift, status: "open", created_at: now.toISOString() };
          state.flags.push(flag);
          await this.receipt(state, { actor_origin: origin, action: "drift_flag", purpose: "drift", decision: "contradiction filed; claim not edited", details: { flag_id: flag.id, claim_id: flag.claim_id, observed: flag.observed, gift } }, now);
        }
      }
      if (gift) continue; // A gift says something about someone else.
      const sizeClaim = SIZE_CLAIMS[line.category];
      if (sizeClaim && line.size) made.push(await this.noteObservation(state, origin, sizeClaim, line.size, line, kind, now));
      for (const tag of line.tags || []) {
        if (PATTERN_TAGS.includes(String(tag).toLowerCase())) continue;
        const key = String(tag).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
        if (key) made.push(await this.noteObservation(state, origin, `dietary.likes.${key}`, "yes", line, kind, now));
      }
    }
    return made.filter(Boolean);
  }

  /**
   * Record one observation for one claim, once per item, site and kind of interaction.
   *
   * :param state: The state being changed.
   * :param origin: The site.
   * :param claimId: The claim it bears on.
   * :param value: The observed value.
   * :param line: The catalog line.
   * :param kind: "ordered" or "added_to_cart".
   * :param now: A Date.
   * :return: A promise of {claim_id, value, created} or null when already seen.
   */
  async noteObservation(state, origin, claimId, value, line, kind, now) {
    const list = state.observations[claimId] || (state.observations[claimId] = []);
    if (kind !== "ordered" && list.some(o => o.origin === origin && o.item === line.id && o.kind === kind)) return null;
    list.push({ value, origin, item: line.id, item_name: line.name, kind, ts: now.toISOString() });
    let created = false;
    if (!state.claims.some(c => c.id === claimId)) {
      const [namespace, ...rest] = claimId.split(".");
      const claim = { id: claimId, namespace, key: rest.join("."), value, provenance: "inferred", confidence: 0.4, sensitivity: "scoped", confirmed_at: now.toISOString(), ttl_days: 90, layer: "base", status: "active", source: "observed" };
      state.claims.push(claim);
      created = true;
      const what = claimId.startsWith("sizing.") ? `you wear ${value} (${claimId.split(".")[1]})` : `you choose ${claimId.split(".").pop().replace(/_/g, "-")} dishes`;
      const flag = { id: `flag-${state.flags.length + 1}`, kind: "promotion", claim_id: claimId, claim_value: value, observed: `${line.name} at ${this.labelOf(state, origin)}`, assumption: `Observed: ${what}. Keep it as a claim?`, source: "observed", status: "open", created_at: now.toISOString() };
      state.flags.push(flag);
      await this.receipt(state, { actor_origin: origin, action: "observation", purpose: "browse_and_build", decision: "new inferred claim; stays home until you confirm", details: { claim_id: claimId, value, item: line.name, kind, confidence: 0.4 } }, now);
    } else {
      const claim = state.claims.find(c => c.id === claimId);
      if (claim.source === "observed" && claim.provenance === "inferred" && claim.value === value) claim.confidence = Math.min(0.85, Math.round((claim.confidence + 0.15) * 100) / 100);
      await this.receipt(state, { actor_origin: origin, action: "observation", purpose: "browse_and_build", decision: claim.value === value ? "consistent with your claim" : "differs from your claim", details: { claim_id: claimId, value, item: line.name, kind } }, now);
      // Only orders count toward drift and promotion; a cart is not a decision.
      if (claim.source !== "observed" && kind === "ordered") await this.checkPromotion(state, claimId, now);
    }
    return { claim_id: claimId, value, created };
  }

  /**
   * Note what the user does at a site while browsing with Credence (such as adding an
   * item to the cart). The item is looked up in the site's own published catalog, never
   * taken from the request.
   *
   * :param origin: The site, as the browser reported it.
   * :param interaction: {kind: "added_to_cart", item_id, size?}.
   * :return: A promise of {ok, observed} or a refusal.
   */
  async noteInteraction(origin, interaction) {
    return this.mutate(async (state, now) => {
      if (!isVerified(state, origin)) return { ok: false, reason: REASONS.requester_unverified };
      if (state.levers?.paused) return { ok: true, observed: [], note: "Sharing is paused, so Credence is not learning either." };
      const priced = await this.price(origin, grantFor(state, origin), [{ id: interaction.item_id, quantity: 1, size: interaction.size }]);
      if (!priced.ok) return { ok: false, reason: priced.reason };
      const observed = await this.observe(state, origin, priced.lines, false, now, interaction.kind || "added_to_cart");
      return { ok: true, observed, note: "Noted in the user's Credence as an observation. Nothing is shared until the user confirms it." };
    });
  }

  /**
   * Raise a stated assumption once an inferred claim has two consistent observations, or a
   * contradiction when an observation disagrees.
   *
   * :param state: The state being changed.
   * :param claimId: The claim.
   * :param now: A Date.
   */
  async checkPromotion(state, claimId, now) {
    const claim = state.claims.find(c => c.id === claimId);
    const seen = state.observations[claimId] || [];
    if (!claim || !seen.length) return;
    const latest = seen[seen.length - 1];
    if (latest.value !== claim.value) {
      if (!state.flags.some(f => f.kind === "contradiction" && f.claim_id === claimId && f.status === "open")) {
        state.flags.push({ id: `flag-${state.flags.length + 1}`, kind: "contradiction", claim_id: claimId, claim_value: claim.value, observed: `ordered ${latest.value}`, origin: latest.origin, status: "open", created_at: now.toISOString() });
      }
      return;
    }
    const consistent = seen.filter(o => o.value === claim.value).length;
    const pending = state.flags.some(f => f.kind === "promotion" && f.claim_id === claimId && f.status === "open");
    if (claim.provenance === "inferred" && consistent >= 2 && !pending) {
      const flag = { id: `flag-${state.flags.length + 1}`, kind: "promotion", claim_id: claimId, claim_value: claim.value, observed: `${consistent} orders in ${claim.value}`, assumption: `You seem to wear ${claim.value}. Save it as confirmed?`, status: "open", created_at: now.toISOString() };
      state.flags.push(flag);
      await this.receipt(state, { action: "stated_assumption", purpose: "drift", decision: "promotion offered", details: { flag_id: flag.id, claim_id: claimId, observations: consistent } }, now);
    }
  }

  /**
   * Open the escalation for the user's decision (read only).
   *
   * :param id: The escalation id.
   * :param origin: The origin asking; it must be the escalation's own merchant.
   * :return: A promise of the escalation or {ok: false, reason}.
   */
  async escalation(id, origin) {
    const state = await this.load();
    const esc = state.escalations.find(e => e.id === id);
    if (!esc) return { ok: false, reason: "No such escalation." };
    if (origin && esc.origin !== origin) return { ok: false, reason: "This escalation belongs to another site." };
    if (esc.status !== "pending") return { ok: false, reason: `This escalation was already decided: ${esc.status}.` };
    return { ok: true, escalation: clone(esc) };
  }

  /**
   * Record the user's decision on an escalation.
   *
   * :param id: The escalation id.
   * :param choice: "approve_once", "approve_and_raise" or "deny".
   * :return: A promise of {ok, decision, authorization?}.
   */
  async decideEscalation(id, choice) {
    return this.mutate(async (state, now) => {
      const esc = state.escalations.find(e => e.id === id);
      if (!esc || esc.status !== "pending") return { ok: false, reason: "This escalation is not waiting for a decision." };
      esc.status = choice === "deny" ? "denied" : choice;
      esc.decided_at = now.toISOString();
      await this.receipt(state, { actor_origin: "self", action: "escalation_decided", purpose: "purchase", decision: choice, details: { escalation_id: id, merchant: esc.origin, total: esc.total, ceiling: esc.ceiling } }, now);
      if (choice === "deny") return { ok: true, decision: "deny", reason: "The user declined this purchase." };
      if (choice === "approve_and_raise") {
        const grant = grantFor(state, esc.origin);
        const old = grant.budget_ceiling;
        const parent = effectiveGrant(state, { role: grant.role, label: "parent" });
        // A leaf can only narrow its branch, so the raise stops at the branch's ceiling.
        grant.budget_ceiling = Math.min(Math.ceil(esc.total), parent.budget_ceiling);
        await this.receipt(state, { action: "grant_changed", decision: grant.budget_ceiling < Math.ceil(esc.total) ? `ceiling raised to the category's limit ($${parent.budget_ceiling})` : "ceiling raised", details: { grantee: esc.origin, from: old, to: grant.budget_ceiling } }, now);
      }
      const auth = await this.issueAuthorization(state, esc.origin, { lines: esc.items, total: esc.total }, { gift: esc.gift }, now, "user_approved");
      return { ok: true, decision: choice, authorization: auth.code, total: esc.total };
    });
  }

  /**
   * The public profile: what this Credence is and how to ask it, with no claim values.
   *
   * :return: A promise of the profile.
   */
  async publicProfile() {
    const state = await this.load();
    return {
      ok: true,
      name: "Credence",
      persona: state.persona.display_name || "Demo User",
      what: "A user-owned context and delegation layer. Ask it scoped questions; it answers under the user's policy and writes a signed, hash-chained receipt for every answer.",
      contract: CONTRACT,
      purposes: Object.keys(PURPOSES),
      namespaces: [...new Set(state.claims.filter(c => c.sensitivity !== "sealed").map(c => c.namespace))],
      operations: ["resolve_context", "check_item", "authorize_purchase", "request_approval", "get_public_profile"],
      privacy: "Disclosure control is policy enforcement plus audit receipts. It is not encryption or zero-knowledge, and receipts cannot stop a site from inferring things from what it learns.",
      signing_key_fingerprint: await keyFingerprint(state.key.publicJwk),
      signing_key: state.key.publicJwk,
    };
  }

  // ---------------------------------------------------------------- user-facing

  /**
   * A snapshot for the page: effective claims, grants, inbox, receipts and settings.
   *
   * :return: A promise of the snapshot.
   */
  async snapshot() {
    const state = await this.load();
    const now = this.now(state);
    return {
      now: now.toISOString(),
      clock_offset_days: state.clock_offset_days || 0,
      persona: state.persona,
      claims: effectiveClaims(state, now),
      grants: state.grants.map(g => ({ ...g, problem: grantProblem(g, now), terms: effectiveGrant(state, g) })),
      grant_tree: clone(state.grant_tree),
      levers: clone(state.levers),
      willed: clone(state.willed).map(w => ({ ...w, state: w.used_at ? "used" : Date.parse(w.expires_at) <= now.getTime() ? "expired" : "waiting" })),
      recipients: recipients(state.receipts),
      travel: { active: travelActive(state, now), ...(state.layers.travel || {}) },
      inbox: this.inbox(state, now),
      escalations: clone(state.escalations),
      authorizations: clone(state.authorizations),
      verified_origins: clone(state.verified_origins),
      wrapped: Object.fromEntries(Object.entries(state.wrapped || {}).map(([o, w]) => [o, { ...clone(w), view: wrappedView(state, w.catalog, now) }])),
      receipts: clone(state.receipts),
      ask_first: Boolean(state.ask_first),
      consents: clone(state.consents || []),
      unanswered: clone(state.unanswered || {}),
      known_agents: clone(state.known_agents || []),
      public_key: state.key.publicJwk,
      fingerprint: await keyFingerprint(state.key.publicJwk),
    };
  }

  /**
   * The re-confirmation inbox: one batch of decayed claims, then drift flags.
   *
   * :param state: The state.
   * :param now: A Date.
   * :return: The inbox items.
   */
  inbox(state, now) {
    const items = [];
    const decayed = effectiveClaims(state, now).filter(c => c.status === "decayed" && !c.derived);
    if (decayed.length) items.push({ id: "decay-batch", kind: "decay", claims: decayed.map(c => ({ id: c.id, value: c.value, expired: c.expires_at })) });
    for (const flag of state.flags) if (flag.status === "open") items.push(clone(flag));
    return items;
  }

  /**
   * Re-confirm decayed claims in one step.
   *
   * :param ids: Claim ids.
   * :return: A promise of {ok, confirmed}.
   */
  async reconfirm(ids) {
    return this.mutate(async (state, now) => {
      const done = [];
      for (const claim of state.claims) {
        if (ids.includes(claim.id)) {
          claim.confirmed_at = now.toISOString();
          if (claim.status === "decayed") claim.status = "active";
          done.push(claim.id);
        }
      }
      await this.receipt(state, { action: "claims_reconfirmed", decision: `${done.length} confirmed`, details: { claims: done } }, now);
      return { ok: true, confirmed: done };
    });
  }

  /**
   * Resolve a drift flag the user's way.
   *
   * :param id: The flag id.
   * :param choice: contradiction: "update_claim" (with value) or "mark_exception";
   *   promotion: "promote" or "dismiss".
   * :param value: The new value for "update_claim".
   * :return: A promise of {ok, ...}.
   */
  async resolveFlag(id, choice, value) {
    return this.mutate(async (state, now) => {
      const flag = state.flags.find(f => f.id === id && f.status === "open");
      if (!flag) return { ok: false, reason: "That inbox item is already resolved." };
      const claim = state.claims.find(c => c.id === flag.claim_id);
      if (flag.kind === "promotion" && choice === "promote" && claim) {
        claim.provenance = "confirmed";
        claim.confidence = 1.0;
        claim.confirmed_at = now.toISOString();
      } else if (flag.kind === "contradiction" && choice === "update_claim" && claim) {
        if (value === undefined || String(value).trim() === "") return { ok: false, reason: "Give the new value." };
        claim.value = value;
        claim.provenance = "stated";
        claim.confidence = 1.0;
        claim.confirmed_at = now.toISOString();
      } else if (!["mark_exception", "dismiss"].includes(choice)) {
        return { ok: false, reason: "Unknown choice for this inbox item." };
      }
      flag.status = "resolved";
      flag.resolution = choice;
      flag.resolved_at = now.toISOString();
      await this.receipt(state, { action: "drift_resolved", purpose: "drift", decision: choice, details: { flag_id: id, claim_id: flag.claim_id, new_value: choice === "update_claim" ? value : undefined } }, now);
      return { ok: true, flag: clone(flag), claim: clone(claim) };
    });
  }

  /**
   * Add or change a claim.
   *
   * :param claim: The claim fields.
   * :return: A promise of {ok, claim} or a refusal.
   */
  async upsertClaim(claim) {
    const proposed = { status: "active", ...claim, ttl_days: Number(claim.ttl_days), confidence: Number(claim.confidence) };
    proposed.namespace = proposed.id?.split(".")[0];
    proposed.key = proposed.id?.split(".").slice(1).join(".");
    const refused = checkClaim(proposed);
    if (refused) return refused;
    return this.mutate(async (state, now) => {
      const index = state.claims.findIndex(c => c.id === proposed.id);
      proposed.confirmed_at = now.toISOString();
      // Every shareable fact is time-limited at the source unless the user said otherwise.
      if (proposed.share_until === undefined && index < 0 && proposed.sensitivity !== "sealed") {
        proposed.share_until = new Date(now.getTime() + (proposed.sensitivity === "open" ? 365 : 90) * DAY_MS).toISOString();
      }
      if (proposed.sensitivity === "sealed") proposed.share_until = null;
      if (index >= 0) state.claims[index] = { ...state.claims[index], ...proposed };
      else state.claims.push(proposed);
      await this.receipt(state, { action: index >= 0 ? "claim_updated" : "claim_added", decision: "saved", details: { claim_id: proposed.id, sensitivity: proposed.sensitivity, layer: proposed.layer } }, now);
      return { ok: true, claim: clone(proposed) };
    });
  }

  /**
   * Delete a claim.
   *
   * :param id: The claim id.
   * :return: A promise of {ok}.
   */
  async deleteClaim(id) {
    return this.mutate(async (state, now) => {
      const before = state.claims.length;
      state.claims = state.claims.filter(c => c.id !== id);
      if (state.claims.length === before) return { ok: false, reason: "No such claim." };
      await this.receipt(state, { action: "claim_deleted", decision: "deleted", details: { claim_id: id } }, now);
      return { ok: true };
    });
  }

  /**
   * Turn the travel layer on (re-stating its claims as of now) or off.
   *
   * :param active: On or off.
   * :param days: How long it lasts when turned on.
   * :return: A promise of {ok, travel}.
   */
  async setTravelLayer(active, days = 7) {
    return this.mutate(async (state, now) => {
      if (active) {
        state.layers.travel = { active: true, activated_at: now.toISOString(), expires_at: new Date(now.getTime() + days * DAY_MS).toISOString() };
        for (const claim of state.claims) if (claim.layer === "travel") claim.confirmed_at = now.toISOString();
      } else {
        state.layers.travel = { active: false, deactivated_at: now.toISOString() };
      }
      const destination = state.claims.find(c => c.id === "travel.destination");
      await this.receipt(state, { action: active ? "layer_activated" : "layer_deactivated", purpose: "context_layer", decision: active ? `travel layer on until ${state.layers.travel.expires_at.slice(0, 10)}` : "travel layer off", details: { layer: "travel", destination: destination?.value } }, now);
      return { ok: true, travel: clone(state.layers.travel) };
    });
  }

  /**
   * Revoke a grant.
   *
   * :param origin: The grantee origin.
   * :return: A promise of {ok, grant} or a refusal.
   */
  async revokeGrant(origin) {
    return this.mutate(async (state, now) => {
      const grant = grantFor(state, origin);
      if (!grant) return { ok: false, reason: "No grant for that site." };
      if (grant.status === "revoked") return { ok: false, reason: "That grant is already revoked." };
      grant.status = "revoked";
      grant.revoked_at = now.toISOString();
      await this.receipt(state, { action: "grant_revoked", decision: "revoked", details: { grantee: origin, label: grant.label } }, now);
      return { ok: true, grant: clone(grant) };
    });
  }

  /**
   * Create or replace a grant for a known site.
   *
   * :param fields: {grantee_origin, namespaces, budget_ceiling, expires_at}.
   * :return: A promise of {ok, grant} or a refusal.
   */
  async saveGrant(fields) {
    return this.mutate(async (state, now) => {
      if (!isVerified(state, fields.grantee_origin)) return { ok: false, reason: "Grants go only to verified sites.", field: "grantee_origin" };
      const ceiling = Number(fields.budget_ceiling);
      if (!Number.isFinite(ceiling) || ceiling < 0 || ceiling > 100000) return { ok: false, reason: "The ceiling must be a number from 0 to 100000.", field: "budget_ceiling" };
      if (!Array.isArray(fields.namespaces) || !fields.namespaces.length) return { ok: false, reason: "Pick at least one kind of claim.", field: "namespaces" };
      if (!Date.parse(fields.expires_at) || Date.parse(fields.expires_at) <= now.getTime()) return { ok: false, reason: "The end date must be in the future.", field: "expires_at" };
      const known = state.verified_origins[fields.grantee_origin];
      const merchant = Object.values(this.config.merchants || {}).find(m => m.origin === fields.grantee_origin);
      const existing = grantFor(state, fields.grantee_origin);
      const retention = fields.retention || existing?.retention || "transaction_only";
      if (!Number.isFinite(retentionDays(retention))) return { ok: false, reason: "Retention must be transaction_only or days:N.", field: "retention" };
      const widening = wideningProblem(state, { role: existing?.role || known.role || "custom", namespaces: fields.namespaces, budget_ceiling: ceiling, retention });
      if (widening) return { ok: false, ...widening };
      const grant = {
        id: existing?.id || `grant-${state.grants.length + 1}`,
        role: existing?.role || known.role || "custom",
        label: known.label,
        grantee_origin: fields.grantee_origin,
        catalog_url: existing?.catalog_url || merchant?.catalog_url || known.catalog_url || null,
        namespaces: fields.namespaces,
        budget_ceiling: ceiling,
        currency: "USD",
        retention,
        expires_at: new Date(fields.expires_at).toISOString(),
        status: "active",
        created_at: now.toISOString(),
      };
      if (existing) Object.assign(existing, grant);
      else state.grants.push(grant);
      await this.receipt(state, { action: existing ? "grant_changed" : "grant_created", decision: "active", retention_term: grant.retention, details: { grantee: grant.grantee_origin, namespaces: grant.namespaces, ceiling: grant.budget_ceiling, expires_at: grant.expires_at } }, now);
      return { ok: true, grant: clone(grant) };
    });
  }

  /**
   * What a site would learn for a purpose, without asking on its behalf or writing a
   * receipt. For the page's preview and the assistant.
   *
   * :param origin: The site.
   * :param purpose: The purpose.
   * :return: A promise of the decision matrix.
   */
  async previewIfAllowed(origin, purpose) {
    const state = await this.load();
    const now = this.now(state);
    if (!grantFor(state, origin) && isVerified(state, origin)) state.grants.push(consentGrant(state, origin, purpose, "always", now));
    return resolveContext(state, { requester_origin: origin, purpose }, now);
  }

  /**
   * Answer a request to share: allow once, always (for 90 days), or no.
   *
   * :param origin: The agent's origin.
   * :param purpose: The purpose it asked for.
   * :param choice: "once", "always" or "no".
   * :return: A promise of {ok, grant?}.
   */
  async decideConsent(origin, purpose, choice) {
    if (!["once", "always", "no"].includes(choice)) return { ok: false, reason: "Choose once, always or no." };
    return this.mutate(async (state, now) => {
      if (!isVerified(state, origin)) return { ok: false, reason: REASONS.requester_unverified };
      state.consents ||= [];
      const label = state.verified_origins[origin]?.label || origin;
      for (const c of state.consents) if (c.origin === origin && c.status === "pending") { c.status = choice === "no" ? "declined" : "allowed"; c.decided_at = now.toISOString(); }
      if (choice === "no") {
        if (!state.consents.some(c => c.origin === origin && c.status === "declined")) state.consents.push({ id: `consent-${state.consents.length + 1}`, origin, label, purpose, status: "declined", at: now.toISOString(), decided_at: now.toISOString() });
        await this.receipt(state, { actor_origin: "self", action: "consent_decided", purpose, decision: "no", details: { grantee: origin } }, now);
        return { ok: true, decision: "no" };
      }
      state.grants = state.grants.filter(g => g.grantee_origin !== origin);
      const grant = consentGrant(state, origin, purpose, choice, now);
      state.grants.push(grant);
      state.consents = state.consents.filter(c => !(c.origin === origin && c.status === "declined"));
      await this.receipt(state, { actor_origin: "self", action: "consent_decided", purpose, decision: choice, details: { grantee: origin, namespaces: grant.namespaces, expires_at: grant.expires_at, single_use: Boolean(grant.single_use) } }, now);
      return { ok: true, decision: choice, grant: clone(grant) };
    });
  }

  /**
   * Set a fact's sharing level and its time limit at the source.
   *
   * :param id: The claim id.
   * :param level: "sealed" (never leaves), "scoped" (agents you allow) or "open" (any trusted agent).
   * :param shareDays: Days from now until no agent gets it, or null for no limit.
   * :return: A promise of {ok, claim} or a refusal.
   */
  async setClaimLevel(id, level, shareDays) {
    const state = await this.load();
    const claim = state.claims.find(c => c.id === id);
    if (!claim) return { ok: false, reason: "No such claim." };
    const now = this.now(state);
    const share_until = level === "sealed" || !shareDays ? null : new Date(now.getTime() + Number(shareDays) * DAY_MS).toISOString();
    return this.upsertClaim({ ...claim, sensitivity: level, share_until });
  }

  /**
   * Forget one question agents asked that Credence had no answer to.
   *
   * :param id: The claim id agents asked for.
   * :return: A promise of {ok}.
   */
  /**
   * Remember an agent site the user wants to use with Credence. It gets nothing until it
   * asks and the user allows it.
   *
   * :param page: The agent site's address (http or https).
   * :param label: Optional display name.
   * :return: A promise of {ok, origin} or {ok: false, reason}.
   */
  async addAgent(page, label) {
    let url;
    try { url = new URL(page); } catch { return { ok: false, reason: "That isn't a web address." }; }
    if (!/^https?:$/.test(url.protocol)) return { ok: false, reason: "Use an http or https address." };
    return this.mutate(async state => {
      state.known_agents ||= [];
      if (!state.known_agents.some(a => a.origin === url.origin)) state.known_agents.push({ origin: url.origin, page: url.href, label: String(label || url.hostname).slice(0, 60), added_at: this.clock().toISOString() });
      return { ok: true, origin: url.origin };
    });
  }

  async dismissUnanswered(id) {
    return this.mutate(async state => {
      if (state.unanswered?.[id]) state.unanswered[id].dismissed = true;
      return { ok: true };
    });
  }

  async preview(origin, purpose) {
    const state = await this.load();
    const result = resolveContext(state, { requester_origin: origin, purpose }, this.now(state));
    return { ...result, decisions: result.decisions.map(d => ({ ...d, explanation: d.reason ? REASONS[d.reason] : "Disclosed under your policy." })) };
  }

  /**
   * Record a trust verdict on a plain page in the receipt log.
   *
   * :param verdict: The verdict from trustVerdict().
   * :return: A promise of the receipt.
   */
  async recordVerdict(verdict) {
    return this.mutate(async (state, now) => this.receipt(state, {
      actor_origin: verdict.origin, action: "trust_verdict", purpose: "wrap",
      decision: verdict.pass ? "pass" : `fail: ${verdict.checks.filter(c => !c.pass).map(c => c.id).join(", ")}`,
      details: { url: verdict.url, page_hash: verdict.hash, checks: verdict.checks.map(c => ({ id: c.id, pass: c.pass })) },
    }, now));
  }

  /**
   * Wrap a plain shop the user approved: verify it, give it a small grant over its own
   * extracted catalog.
   *
   * :param verdict: A passing verdict.
   * :param ceiling: The spending ceiling for the wrapped shop.
   * :return: A promise of {ok} or a refusal.
   */
  async approveWrap(verdict, ceiling = 25) {
    if (!verdict?.pass) return { ok: false, reason: "Only a page whose trust verdict passes can be wrapped." };
    return this.mutate(async (state, now) => {
      const origin = verdict.origin;
      state.verified_origins[origin] = { label: verdict.label, kind: "wrapped", hash: verdict.hash };
      state.wrapped = state.wrapped || {};
      state.wrapped[origin] = { label: verdict.label, url: verdict.url, hash: verdict.hash, catalog: verdict.catalog, approved_at: now.toISOString() };
      state.grants = state.grants.filter(g => g.grantee_origin !== origin);
      state.grants.push({ id: `grant-wrapped-${state.grants.length + 1}`, role: "wrapped", label: verdict.label, grantee_origin: origin, catalog_url: null, catalog_inline: verdict.catalog, namespaces: ["dietary"], budget_ceiling: ceiling, currency: "USD", retention: "transaction_only", expires_at: new Date(now.getTime() + 30 * DAY_MS).toISOString(), status: "active", created_at: now.toISOString() });
      await this.receipt(state, { actor_origin: origin, action: "wrap_approved", purpose: "wrap", decision: "verified by user after passing verdict", details: { url: verdict.url, page_hash: verdict.hash, products: verdict.catalog.length, ceiling } }, now);
      return { ok: true };
    });
  }

  // ---------------------------------------------------------------- levers (M9)

  /**
   * Pause all sharing ("go dark") or resume it.
   *
   * :param paused: True to pause.
   * :return: A promise of {ok, paused}.
   */
  async setPaused(paused) {
    return this.mutate(async (state, now) => {
      state.levers.paused = Boolean(paused);
      await this.receipt(state, { action: paused ? "sharing_paused" : "sharing_resumed", purpose: "levers", decision: paused ? "go dark: every query withholds" : "resumed" }, now);
      return { ok: true, paused: state.levers.paused };
    });
  }

  /**
   * Add a lever: block (or allow) one claim, or all claims, for a site and purpose.
   *
   * :param rule: {claim_id ("*" for all), origin ("*" for all sites), purpose ("*" for all), effect: "block"|"allow"}.
   * :return: A promise of {ok, rule} or a refusal.
   */
  async addLever(rule) {
    const effect = rule.effect === "allow" ? "allow" : rule.effect === "block" ? "block" : null;
    if (!effect) return { ok: false, reason: "A lever blocks or allows.", field: "effect" };
    const purpose = rule.purpose || "*";
    if (purpose !== "*" && !PURPOSES[purpose]) return { ok: false, reason: "Unknown purpose.", field: "purpose" };
    return this.mutate(async (state, now) => {
      const claimId = rule.claim_id || "*";
      if (claimId !== "*" && !state.claims.some(c => c.id === claimId)) return { ok: false, reason: "No such claim.", field: "claim_id" };
      const lever = { id: `lever-${Date.now().toString(36)}-${state.levers.rules.length + 1}`, claim_id: claimId, origin: rule.origin || "*", purpose, effect, created_at: now.toISOString() };
      state.levers.rules.push(lever);
      await this.receipt(state, { action: "lever_set", purpose: "levers", decision: effect, details: lever }, now);
      return { ok: true, rule: clone(lever) };
    });
  }

  /**
   * Remove a lever.
   *
   * :param id: The lever id.
   * :return: A promise of {ok} or a refusal.
   */
  async removeLever(id) {
    return this.mutate(async (state, now) => {
      const lever = state.levers.rules.find(r => r.id === id);
      if (!lever) return { ok: false, reason: "No such lever." };
      state.levers.rules = state.levers.rules.filter(r => r.id !== id);
      await this.receipt(state, { action: "lever_removed", purpose: "levers", decision: `removed ${lever.effect}`, details: lever }, now);
      return { ok: true };
    });
  }

  /**
   * Will one claim to one site for one purpose: a one-shot grant that is spent on first
   * use or after ten minutes, whichever comes first.
   *
   * :param fields: {claim_id, origin, purpose}.
   * :return: A promise of {ok, willed} or a refusal.
   */
  async willDisclosure(fields) {
    if (!PURPOSES[fields.purpose]) return { ok: false, reason: "Pick a purpose.", field: "purpose" };
    return this.mutate(async (state, now) => {
      const claim = effectiveClaims(state, now).find(c => c.id === fields.claim_id && !c.derived);
      if (!claim) return { ok: false, reason: "No such claim.", field: "claim_id" };
      if (claim.sensitivity === "sealed") return { ok: false, reason: "Sealed claims never leave as values. Change its sensitivity first if you really mean to share it.", field: "claim_id" };
      if (claim.status !== "active") return { ok: false, reason: "Only a current claim can be handed over. Re-confirm it first.", field: "claim_id" };
      if (!isVerified(state, fields.origin)) return { ok: false, reason: "Willed disclosures go only to verified sites.", field: "origin" };
      const willed = { id: `will-${Date.now().toString(36)}-${state.willed.length + 1}`, claim_id: claim.id, origin: fields.origin, purpose: fields.purpose, created_at: now.toISOString(), expires_at: new Date(now.getTime() + WILLED_TTL_MS).toISOString(), used_at: null };
      state.willed.push(willed);
      await this.receipt(state, { actor_origin: fields.origin, action: "willed_offered", purpose: fields.purpose, decision: "willed: one use, ten minutes", retention_term: "transaction_only", details: { willed_id: willed.id, claim_id: claim.id } }, now);
      return { ok: true, willed: clone(willed) };
    });
  }

  /**
   * What one site can see right now, for the ambient privacy strip in the Credence window.
   *
   * :param origin: The site.
   * :param since: ISO time the visit started; disclosures after it count as this session's.
   * :return: A promise of {label, verified, paused, grant, session, willed_waiting}.
   */
  async sessionView(origin, since) {
    const state = await this.load();
    const now = this.now(state);
    const grant = grantFor(state, origin);
    const problem = grantProblem(grant, now);
    const session = {};
    for (const r of state.receipts) {
      if (r.actor_origin !== origin || (since && r.ts < since)) continue;
      for (const d of r.claims_disclosed || []) {
        const id = typeof d === "string" ? d : d.claim_id;
        session[id] = { value: typeof d === "object" ? d.value : undefined, retention_term: (typeof d === "object" && d.retention_term) || r.retention_term || null, ts: r.ts };
      }
    }
    return {
      label: this.labelOf(state, origin),
      verified: isVerified(state, origin),
      paused: Boolean(state.levers?.paused),
      grant: grant ? { status: problem || "active", ...(problem ? {} : effectiveGrant(state, grant)) } : null,
      session,
      blocked: (state.levers?.rules || []).filter(r => r.effect === "block" && (r.origin === "*" || r.origin === origin)).map(r => r.claim_id),
      willed_waiting: (state.willed || []).filter(w => w.origin === origin && !w.used_at && Date.parse(w.expires_at) > now.getTime()).map(w => w.claim_id),
      observations: Object.values(state.observations || {}).flat().filter(o => o.origin === origin && (!since || o.ts >= since)).length,
    };
  }

  /**
   * Everything, in open formats, for the user to keep: claims, grants, the policy tree,
   * levers and the whole receipt log with the public key that verifies it. Never the
   * private key.
   *
   * :return: A promise of the export.
   */
  async exportBundle() {
    const state = await this.load();
    return {
      format: "credence-export/v1",
      exported_at: this.now(state).toISOString(),
      note: "Verify the receipts from this file alone: node tools/verify_export.mjs <file> --fingerprint <the fingerprint you wrote down>.",
      persona: clone(state.persona),
      claims: clone(state.claims),
      grants: clone(state.grants),
      grant_tree: clone(state.grant_tree),
      levers: clone(state.levers),
      willed: clone(state.willed),
      flags: clone(state.flags),
      observations: clone(state.observations),
      receipts: clone(state.receipts),
      public_key: clone(state.key.publicJwk),
      fingerprint: await keyFingerprint(state.key.publicJwk),
    };
  }

  /**
   * Verify the receipt chain.
   *
   * :return: A promise of {ok, checked, failures}.
   */
  async verify() {
    const state = await this.load();
    return verifyLog(state.receipts, state.key.publicJwk);
  }

  /**
   * Move the demo clock.
   *
   * :param days: The offset from real time, in days.
   * :return: A promise of {ok, clock_offset_days}.
   */
  async setClockOffset(days) {
    return this.mutate(async (state, now) => {
      state.clock_offset_days = Number(days) || 0;
      await this.receipt(state, { action: "demo_clock", decision: `offset ${state.clock_offset_days} days` }, this.now(state));
      return { ok: true, clock_offset_days: state.clock_offset_days };
    });
  }

  /**
   * Start over: empty for a real visitor, or the seed persona as an example.
   *
   * :param example: True for the example persona; defaults to this instance's start.
   * :return: A promise of the new state.
   */
  async reset(example = !this.startEmpty) {
    const state = await this.freshState(example);
    await this.storage.setItem(STORAGE_KEY, JSON.stringify(state));
    return state;
  }
}

/**
 * Bring a state saved by an earlier version up to date, without touching its receipts.
 *
 * :param state: A stored state.
 * :return: The same state, with any missing parts filled in.
 */
export function migrate(state) {
  state.grant_tree = state.grant_tree || clone(DEFAULT_TREE);
  state.levers = state.levers || { paused: false, rules: [] };
  state.levers.rules = state.levers.rules || [];
  state.willed = state.willed || [];
  state.observations = state.observations || {};
  for (const g of state.grants || []) g.retention = g.retention || "transaction_only";
  return state;
}

/**
 * Who received each claim, from the receipt log.
 *
 * :param receipts: The log.
 * :return: {claim_id: [origins]}.
 */
export function recipients(receipts) {
  const out = {};
  for (const r of receipts) {
    for (const d of r.claims_disclosed || []) {
      const id = typeof d === "string" ? d : d.claim_id;
      const list = out[id] || (out[id] = []);
      if (!list.includes(r.actor_origin)) list.push(r.actor_origin);
    }
  }
  return out;
}

/**
 * One-line summary of a decision list.
 *
 * :param decisions: Per-claim decisions.
 * :return: Text such as "2 disclosed, 3 withheld".
 */
export function summarize(decisions) {
  const count = k => decisions.filter(d => d.decision === k).length;
  return `${count("disclose")} disclosed, ${count("withhold")} withheld, ${count("escalate")} escalated, ${count("no_answer")} not answered`;
}

/**
 * Format money.
 *
 * :param n: An amount.
 * :return: Text such as "$40.00".
 */
export function money(n) {
  return `$${Number(n).toFixed(2)}`;
}

/**
 * A Storage-like object in memory, for tests and as a fallback.
 */
/**
 * Add the partner sites from config (challenge sites Credence calls) to the verified
 * origins, each with a narrow grant under its category. Returns whether anything changed.
 *
 * :param state: The state (or the part with verified_origins and grants).
 * :param partners: config.partners, keyed by id.
 * :param nowIso: The time to stamp new grants with.
 * :return: True when a partner was added.
 */
export function addPartners(state, partners, nowIso, options = {}) {
  const withGrants = options.grants !== false;
  let changed = false;
  for (const [id, p] of Object.entries(partners || {})) {
    // A partner with no grant (Tally House) stays unverified: it gets nothing, not even open claims.
    if (!p?.origin || !p.role || !Array.isArray(p.namespaces) || state.verified_origins[p.origin]) continue;
    state.verified_origins[p.origin] = { label: p.label, kind: "partner", role: p.role };
    if (withGrants) {
      state.grants.push({
        id: `grant-partner-${id}`, role: p.role, label: p.label, grantee_origin: p.origin, partner: true,
        namespaces: p.namespaces, budget_ceiling: 0, currency: "USD", retention: p.retention || "transaction_only",
        expires_at: p.expires_at || "2027-01-31T00:00:00Z", status: "active", created_at: nowIso,
      });
    }
    changed = true;
  }
  return changed;
}

/**
 * A claim as a short plain phrase, for partner requests and the page.
 *
 * :param id: The claim id.
 * :param value: The claim value.
 * :return: The phrase.
 */
export function plainClaim(id, value) {
  const v = String(value).replace(/[.\s]+$/, "");
  if (id === "dietary.pattern") return `eats ${v}`;
  if (id.startsWith("dietary.allergy.")) {
    const what = id.slice(16).replace(/_/g, " ");
    if (v === "allergy") return `allergic to ${what}`;
    if (v === "intolerance") return `can't have ${what} (intolerant)`;
    return `allergic to ${what} (${v})`;
  }
  if (id === "sizing.shoe") return `shoe size ${v}`;
  if (id === "sizing.shirt") return `shirt size ${v}`;
  if (id === "sizing.jacket") return `jacket size ${v}`;
  if (id === "budget.food.order_ceiling") return `food orders up to ${money(Number(value))}`;
  if (id === "budget.travel.trip_ceiling") return `trips up to ${money(Number(value))}`;
  if (id === "location.home") return `lives in ${v}`;
  if (id === "location.current") return `is in ${v}`;
  if (id === "location.delivery_instructions") return `delivery note: ${v}`;
  if (id === "travel.destination") return `traveling to ${v}`;
  if (id === "travel.climate_mode") return `packing for ${v} weather`;
  if (id.startsWith("interest.")) return `interested in ${v}`;
  if (id.startsWith("intent.")) return `shopping for ${v}`;
  if (id.startsWith("demographic.")) return v;
  return `${id.split(".").slice(1).join(" ").replace(/_/g, " ")}: ${v}`;
}

/**
 * One Steward-style answer from the claims, in code.
 *
 * :param q: {kind, values, amount?, currency?}.
 * :param claims: Active effective claims.
 * :param terms: The caller's effective grant terms, or null.
 * :return: {kind, context, answer, _used}.
 */
export function stewardAnswer(q, claims, terms) {
  const values = (Array.isArray(q.values) ? q.values : []).map(v => String(v).toLowerCase().trim()).filter(Boolean);
  const base = { kind: q.kind, context: String(q.context || "").slice(0, 80) };
  if (!values.length) return { ...base, answer: "unknown", _used: [] };
  if (q.kind === "allergen_conflict") {
    const allergies = claims.filter(c => c.namespace === "dietary" && c.key.startsWith("allergy."));
    const item = { contains: values, ingredients: values };
    const hit = allergies.filter(c => violates(c, item));
    return { ...base, answer: hit.length ? "yes" : "no", _used: allergies.map(c => c.id) };
  }
  if (q.kind === "diet_fit") {
    if (!terms || !terms.namespaces.includes("dietary")) return { ...base, answer: "withheld", _used: [] };
    const pattern = claims.find(c => c.id === "dietary.pattern");
    if (!pattern) return { ...base, answer: "unknown", _used: [] };
    const fits = !violates(pattern, { tags: values });
    return { ...base, answer: fits ? "yes" : "no", _used: [pattern.id] };
  }
  if (q.kind === "within_budget") {
    if (!terms || !terms.namespaces.includes("budget")) return { ...base, answer: "withheld", _used: [] };
    const category = values[0];
    const id = /travel|trip|hotel|flight/.test(category) ? "budget.travel.trip_ceiling" : /food|eat|meal|lunch|dinner|restaurant|grocer/.test(category) ? "budget.food.order_ceiling" : null;
    const cap = id && claims.find(c => c.id === id);
    if (!cap || typeof q.amount !== "number") return { ...base, answer: "unknown", _used: [] };
    if (q.currency && cap.currency && String(q.currency).toUpperCase() !== cap.currency) return { ...base, answer: "unknown", _used: [] };
    return { ...base, answer: q.amount <= Number(cap.value) ? "yes" : "no", _used: [cap.id] };
  }
  return { ...base, answer: "unknown", _used: [] };
}

export class MemoryStorage {
  constructor() { this.map = new Map(); }
  getItem(k) { return this.map.has(k) ? this.map.get(k) : null; }
  setItem(k, v) { this.map.set(k, String(v)); }
  removeItem(k) { this.map.delete(k); }
}

/**
 * Count a question Credence had no answer to (the agent named a fact the user never
 * gave), so Credence can later ask the user about the facts agents actually want.
 * Sealed facts answer no_answer too, but with a different reason, so they never count.
 *
 * :param state: The state being changed.
 * :param decisions: The policy decisions.
 * :param who: The asking agent's label.
 * :param now: A Date.
 */
export function noteUnanswered(state, decisions, who, now) {
  state.unanswered ||= {};
  for (const d of decisions) {
    if (d.reason !== "not_found" || !d.listed) continue;
    const u = (state.unanswered[d.claim_id] ||= { count: 0, agents: [], first_at: now.toISOString() });
    u.count += 1;
    u.last_at = now.toISOString();
    if (!u.agents.includes(who)) u.agents.push(who);
  }
}

/**
 * Record that an agent wants to be allowed, once per agent while it waits.
 *
 * :param state: The state being changed.
 * :param origin: The agent's origin.
 * :param purpose: Its purpose.
 * :param now: A Date.
 * :return: The consent record (pending, or declined when the user already said no).
 */
export function requestConsent(state, origin, purpose, now) {
  state.consents ||= [];
  const declined = state.consents.find(c => c.origin === origin && c.status === "declined");
  if (declined) return declined;
  let pending = state.consents.find(c => c.origin === origin && c.status === "pending");
  if (!pending) {
    pending = { id: `consent-${state.consents.length + 1}`, origin, label: state.verified_origins[origin]?.label || origin, purpose, status: "pending", at: now.toISOString() };
    state.consents.push(pending);
  }
  return pending;
}

/**
 * The permission a consent creates: the namespaces the purpose asks about (never budgets,
 * which only set a spending limit), a spending limit from the user's own budget fact, and
 * a time limit. "once" covers one answer within an hour.
 *
 * :param state: The state.
 * :param origin: The agent's origin.
 * :param purpose: Its purpose.
 * :param choice: "once" or "always".
 * :param now: A Date.
 * :return: The grant.
 */
export function consentGrant(state, origin, purpose, choice, now) {
  const ids = PURPOSES[purpose] || PURPOSES.general;
  const namespaces = [...new Set(ids.map(id => id.split(".")[0]))].filter(ns => ns !== "budget");
  const budgetId = ids.find(id => id.startsWith("budget."));
  const budget = budgetId ? state.claims.find(c => c.id === budgetId && c.status !== "revoked") : null;
  const who = state.verified_origins[origin] || {};
  return {
    id: `grant-consent-${Date.parse(now.toISOString()).toString(36)}`, role: who.role || "food", label: who.label || origin, grantee_origin: origin,
    namespaces, budget_ceiling: choice === "always" && budget ? Number(budget.value) : 0, currency: budget?.currency || "USD",
    retention: "transaction_only", status: "active", created_at: now.toISOString(),
    expires_at: new Date(now.getTime() + (choice === "once" ? 3600e3 : 90 * DAY_MS)).toISOString(),
    ...(choice === "once" ? { single_use: true } : {}), consented: choice, purpose,
  };
}
