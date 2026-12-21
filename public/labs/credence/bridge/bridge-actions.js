// The operations Credence shares with other agent sites, through its action bridge.
//
// Every operation that touches the user's claims is "top-level": it runs only in a
// Credence window that the calling site opens, never in a hidden frame. That window is
// first-party, so it reads the user's real store, and the user can see Credence answer.
// The browser tells us the calling site's origin; we never take it from the request.
//
// Only get_public_profile runs in a hidden frame, and it reads no claims.
import { openCredence, readConfig, isTopLevel } from "../store.js";
import { CredenceWindow } from "./window-ui.js";
import { PURPOSES } from "../core/policy.js";
import { CONTRACT } from "../core/credence.js";

/**
 * Registers the shared operations.
 */
class BridgeActions {
  /**
   * The merchant origins from config.json, which may authorize purchases.
   */
  static merchants = [];

  /**
   * Register every shared operation.
   *
   * :param actions: The runtime registry facade with register(definition).
   */
  static async registerActions(actions) {
    const config = await readConfig();
    BridgeActions.merchants = Object.entries(config.merchants || {}).filter(([role]) => role !== "legacy").map(([, m]) => m.origin);
    if (isTopLevel() && typeof window !== "undefined" && window.opener) CredenceWindow.mount(config);
    actions.register(BridgeActions.profileAction());
    actions.register(BridgeActions.resolveAction());
    actions.register(BridgeActions.checkItemsAction());
    actions.register(BridgeActions.authorizeAction());
    actions.register(BridgeActions.interactionAction());
    actions.register(BridgeActions.stewardAction());
  }

  /**
   * Steward compatibility: the same ask_steward shape Steward (another challenge entry)
   * answers, so a site built to ask a Steward can ask Credence. Answers are computed by the
   * Credence core from the user's claims and are only yes, no, unknown or withheld.
   *
   * :return: The ask_steward definition.
   */
  static stewardAction() {
    return {
      name: "ask_steward",
      description: "Ask the user's Credence up to 12 yes/no questions in Steward's format: allergen_conflict (values: a dish's ingredients or allergens), diet_fit (values: the diets the dish meets) or within_budget (values[0]: the category, such as eating out; give amount and an ISO 4217 currency). Answers come back in order, each yes, no, unknown or withheld, with a reference; the user's list and cap never leave. Opens the user's Credence window.",
      effect: "read",
      availability: "top-level",
      callerOrigins: ["*"],
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["questions"],
        properties: {
          purpose: { type: "string", maxLength: 200 },
          questions: {
            type: "array", minItems: 1, maxItems: 12,
            items: {
              type: "object", additionalProperties: false, required: ["kind", "values", "context"],
              properties: {
                kind: { type: "string", enum: ["allergen_conflict", "diet_fit", "within_budget"] },
                values: { type: "array", minItems: 1, maxItems: 12, items: { type: "string", minLength: 1, maxLength: 40 } },
                amount: { type: "number", minimum: 0, maximum: 1000000 },
                currency: { type: "string", minLength: 3, maxLength: 3 },
                context: { type: "string", minLength: 1, maxLength: 80 },
              },
            },
          },
        },
      },
      execute: BridgeActions.askSteward,
    };
  }

  static async askSteward(args, context) {
    const credence = await openCredence();
    const answer = await credence.askSteward(context.callerOrigin, args);
    CredenceWindow.log("ask_steward", context.callerOrigin, answer);
    return answer;
  }

  static profileAction() {
    return {
      name: "get_public_profile",
      description: "Read what this Credence is and how to ask it: purposes, kinds of claims, operations, privacy terms and its receipt-signing key. Contains no claim values. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: ["*"],
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: BridgeActions.profile,
    };
  }

  /**
   * The public profile, readable without the user's store.
   *
   * :return: A promise of the profile.
   */
  static async profile() {
    return {
      ok: true,
      name: "Credence",
      what: "A user-owned context and delegation layer. A site asks scoped questions for a purpose; Credence answers under the user's policy, applies sensitive claims locally, and writes a signed, hash-chained receipt for every answer.",
      contract: CONTRACT,
      purposes: Object.keys(PURPOSES),
      operations: {
        resolve_context: "Per-claim decisions for a purpose: disclose (a provenance envelope: value, provenance, confidence, confirmed_at, retention_term), withhold (with a reason), escalate, or no_answer (neither confirms nor denies the claim exists). Opens the user's Credence window.",
        check_items: "Pass or fail per item against the user's constraints, without revealing them.",
        authorize_purchase: "Authorize an order under the site's grant; past the grant's edge the user decides in the Credence window.",
        note_interaction: "Tell the user's Credence what the user did at your site (an item added to the cart), so it can learn. It becomes an unconfirmed observation in the user's inbox; nothing is shared until the user confirms it.",
      },
      retention: "Every disclosure carries a retention_term: transaction_only, or days:N. Keep what you learn no longer than that.",
      privacy: "Policy enforcement plus audit receipts. Not encryption or zero-knowledge. Receipts cannot stop a site from inferring things from what it is told.",
    };
  }

  static resolveAction() {
    return {
      name: "resolve_context",
      description: "Ask the user's Credence for their context for one purpose. Returns per-claim decisions made by code: disclosed values, withheld claims with reasons, and for food_ordering the ids of your menu items that meet the user's constraints. Sensitive constraints are applied inside Credence and never sent. Opens the user's Credence window. Changes nothing at your site.",
      effect: "read",
      availability: "top-level",
      callerOrigins: ["*"],
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["purpose"],
        properties: {
          purpose: { type: "string", enum: Object.keys(PURPOSES), description: "Why you need the context." },
          claim_ids: { type: "array", maxItems: 20, items: { type: "string", maxLength: 60 }, description: "Optional: the claim ids (or namespace.*) you need. Default: what the purpose names." },
        },
      },
      execute: BridgeActions.resolve,
    };
  }

  /**
   * Resolve context for the calling origin.
   *
   * :param args: {purpose}.
   * :param context: The bridge context with callerOrigin.
   * :return: A promise of the answer.
   */
  static async resolve(args, context) {
    const credence = await openCredence();
    let answer = await credence.resolveForPeer(context.callerOrigin, { purpose: args.purpose, claim_ids: args.claim_ids });
    if (answer.consent?.status === "pending") {
      // First contact: the user decides in this window, then the agent gets its answer.
      const choice = await CredenceWindow.askConsent(answer.consent, answer.disclosed);
      await credence.decideConsent(context.callerOrigin, args.purpose, choice);
      CredenceWindow.log("consent_decided", context.callerOrigin, { decision: choice });
      answer = await credence.resolveForPeer(context.callerOrigin, { purpose: args.purpose, claim_ids: args.claim_ids });
    }
    answer.summary = BridgeActions.summary(answer);
    CredenceWindow.log("resolve_context", context.callerOrigin, answer);
    return answer;
  }

  /**
   * A fixed-format sentence of what was disclosed, written by code, so an agent can pass it
   * on word for word.
   *
   * :param answer: The resolve answer.
   * :return: The sentence.
   */
  static summary(answer) {
    if (!answer.verified) return "Credence shared nothing: this site is not verified by the user's Credence.";
    const parts = Object.entries(answer.disclosed).map(([id, d]) => `${id}=${d.value}${d.provenance === "inferred" ? " (inferred)" : ""}`);
    const keep = answer.retention_term === "transaction_only" ? "this transaction only" : `${String(answer.retention_term).replace("days:", "")} days`;
    let text = parts.length ? `Credence disclosed: ${parts.join("; ")}. Keep these for ${keep}.` : "Credence disclosed nothing.";
    const reasons = [...new Set(answer.withheld.map(w => w.reason))];
    if (reasons.length) text += ` Withheld: ${answer.withheld.length} (${reasons.join(", ")}).`;
    if (answer.local_filter?.allowed) text += ` Menu items that meet the user's constraints: ${answer.local_filter.allowed.join(", ")}.`;
    if (answer.standing_authority) text += ` Orders up to $${answer.standing_authority.spend_ceiling} are pre-authorized; ask Credence to authorize each order.`;
    return text;
  }

  static interactionAction() {
    return {
      name: "note_interaction",
      description: "Tell the user's Credence that the user added one of your catalog items to the cart, so it can learn their preferences over time. Credence looks the item up in your published catalog and files an unconfirmed observation the user reviews; nothing is shared back until the user confirms it. Runs in the user's Credence window.",
      effect: "write",
      availability: "bridge",
      confirmsInWindow: true,
      callerOrigins: BridgeActions.merchants,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["item_id"],
        properties: {
          kind: { type: "string", enum: ["added_to_cart"] },
          item_id: { type: "string", maxLength: 40, description: "Item id from your catalog." },
          size: { type: "string", maxLength: 20 },
        },
      },
      execute: BridgeActions.interaction,
    };
  }

  /**
   * Record an interaction as an observation, in the user's Credence window.
   *
   * :param args: {kind, item_id, size}.
   * :param context: The bridge context with callerOrigin.
   * :return: A promise of {ok, note}. The site never learns what Credence inferred.
   */
  static async interaction(args, context) {
    const credence = await openCredence();
    const answer = await credence.noteInteraction(context.callerOrigin, { kind: args.kind || "added_to_cart", item_id: args.item_id, size: args.size });
    CredenceWindow.log("note_interaction", context.callerOrigin, answer);
    return { ok: answer.ok, reason: answer.reason, note: answer.ok ? "Noted. The user reviews observations in their Credence; nothing is shared until they confirm." : undefined };
  }

  static checkItemsAction() {
    return {
      name: "check_items",
      description: "Check up to 50 items against the user's dietary constraints. Returns pass or fail per item id only; the constraints are applied inside Credence and not sent. Opens the user's Credence window.",
      effect: "read",
      availability: "top-level",
      callerOrigins: ["*"],
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["items"],
        properties: {
          items: {
            type: "array", minItems: 1, maxItems: 50,
            items: {
              type: "object", additionalProperties: false, required: ["id"],
              properties: {
                id: { type: "string", maxLength: 40 },
                tags: { type: "array", maxItems: 20, items: { type: "string", maxLength: 40 } },
                contains: { type: "array", maxItems: 20, items: { type: "string", maxLength: 40 } },
                ingredients: { type: "array", maxItems: 40, items: { type: "string", maxLength: 80 } },
              },
            },
          },
        },
      },
      execute: BridgeActions.checkItems,
    };
  }

  static async checkItems(args, context) {
    const credence = await openCredence();
    const answer = await credence.checkItemsForPeer(context.callerOrigin, args.items);
    CredenceWindow.log("check_items", context.callerOrigin, answer);
    return answer;
  }

  static authorizeAction() {
    return {
      name: "authorize_purchase",
      description: "Ask the user's Credence to authorize an order at your site, by item id from your catalog (Credence prices it from your published catalog). Inside the user's grant it answers at once with an authorization code. Past the grant's edge, such as over the spending ceiling, the user decides in the Credence window: approve once, approve and raise the ceiling, or deny. Never ask the visitor for card details.",
      effect: "write",
      availability: "bridge",
      confirmsInWindow: true,
      callerOrigins: BridgeActions.merchants,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["items"],
        properties: {
          items: {
            type: "array", minItems: 1, maxItems: 20,
            items: {
              type: "object", additionalProperties: false, required: ["id"],
              properties: {
                id: { type: "string", maxLength: 40, description: "Item id from your catalog." },
                quantity: { type: "integer", minimum: 1, maximum: 20 },
                size: { type: "string", maxLength: 20, description: "Size ordered, for clothing and shoes." },
              },
            },
          },
          gift: { type: "boolean", description: "True when the visitor says the order is a gift for someone else." },
        },
      },
      execute: BridgeActions.authorize,
    };
  }

  /**
   * Authorize, escalating to the user in this window when the policy says so.
   *
   * :param args: {items, gift}.
   * :param context: The bridge context with callerOrigin.
   * :return: A promise of the final decision.
   */
  static async authorize(args, context) {
    const credence = await openCredence();
    const origin = context.callerOrigin;
    const first = await credence.authorizeForPeer(origin, args);
    CredenceWindow.log("authorize_purchase", origin, first);
    if (first.decision !== "escalate") return first;
    const opened = await credence.escalation(first.escalation_id, origin);
    if (!opened.ok) return { ok: false, decision: "deny", reason: opened.reason };
    const choice = await CredenceWindow.askEscalation(opened.escalation);
    const decided = await credence.decideEscalation(first.escalation_id, choice);
    CredenceWindow.log("escalation_decided", origin, decided);
    return { ...decided, escalated: true, ceiling: first.ceiling };
  }
}

export const registerActions = BridgeActions.registerActions;
export { BridgeActions };
