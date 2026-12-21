// Registers the Credence page's operations with the agent runtime. Only the names in
// agent-manifest.json "actions.agentTools" become tools, called website_<name>.
// Each action wraps a method on App.page; the rules live in the Credence core.
import { App } from "./app.js";

/**
 * The Credence page's actions.
 */
class SiteActions {
  /**
   * Register every page action. Waits for the page, because some enums come from config.
   *
   * :param actions: The runtime registry facade.
   */
  static async registerActions(actions) {
    await App.ready;
    const sites = App.page ? [...Object.entries(App.page.config.merchants).filter(([role]) => role !== "legacy").map(([, m]) => m.origin), ...Object.values(App.page.config.partners || {}).map(p => p.origin)] : [];
    actions.register({
      name: "get_credence_overview",
      description: "Read the user's Credence now: claims with sensitivity, provenance, layer and freshness (sealed values are hidden from you), the travel layer, grants, the inbox, and the latest receipts with whether the chain verifies. Call it before answering about any of these, and again in each turn: the user can also change things on the page.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getOverview(),
    });
    actions.register({
      name: "preview_disclosure",
      description: "Show what one site would learn for one purpose, claim by claim, with the reason for each decision. Runs the real policy engine but asks nothing on the site's behalf and writes no receipt.",
      effect: "read",
      inputSchema: {
        type: "object", additionalProperties: false, required: ["site", "purpose"],
        properties: {
          site: { type: "string", enum: sites.length ? sites : ["https://unknown.example"], description: "The site's origin, from website_get_credence_overview." },
          purpose: { type: "string", enum: ["food_ordering", "fashion_shopping", "travel_booking"] },
        },
      },
      execute: args => App.page.preview(args.site, args.purpose),
    });
    actions.register({
      name: "set_travel_layer",
      description: "Call it only when the user asks. Turn the travel context layer on (it shadows home with the trip destination and cold-weather mode for 7 days) or off. Returns the layer's new state. The user can switch it back on the page.",
      effect: "write",
      inputSchema: { type: "object", additionalProperties: false, required: ["active"], properties: { active: { type: "boolean", description: "true to turn it on, false to turn it off." } } },
      execute: args => App.page.setTravel(args.active),
    });
    actions.register({
      name: "resolve_inbox_item",
      description: "Call it only when the user asks. Resolve one inbox item by id from website_get_credence_overview. For kind decay use choice reconfirm. For contradiction use mark_exception, or update_claim with the new value. For promotion use promote or dismiss. Returns the result, or ok false with a reason.",
      effect: "write",
      inputSchema: {
        type: "object", additionalProperties: false, required: ["id", "choice"],
        properties: {
          id: { type: "string", maxLength: 40 },
          choice: { type: "string", enum: ["reconfirm", "mark_exception", "update_claim", "promote", "dismiss"] },
          value: { type: "string", maxLength: 80, description: "The new value, only with update_claim." },
        },
      },
      execute: args => App.page.resolveInbox(args.id, args.choice, args.value),
    });
    actions.register({
      name: "revoke_grant",
      description: "Call it only when the user asks. Revoke one site's grant: it gets no scoped claims and cannot spend until the user grants again. The browser asks the user to confirm. Returns the revoked grant, or ok false with a reason.",
      effect: "irreversible",
      inputSchema: { type: "object", additionalProperties: false, required: ["site"], properties: { site: { type: "string", enum: sites.length ? sites : ["https://unknown.example"], description: "The site's origin." } } },
      execute: args => App.page.revokeGrant(args.site),
    });
    const partners = App.page ? Object.values(App.page.config.partners || {}).filter(p => p.namespaces).map(p => p.origin) : [];
    actions.register({
      name: "share_with_partner",
      description: "Call it before asking a partner site (Lantern Lane or Harbor Hotel). The policy engine decides what that site may learn under its grant and writes a receipt. Returns share_text: put it in your request to the partner word for word, with nothing else about the user. Sealed claims are never in it.",
      effect: "read",
      inputSchema: {
        type: "object", additionalProperties: false, required: ["partner"],
        properties: {
          partner: { type: "string", enum: partners.length ? partners : ["https://unknown.example"], description: "The partner's origin, from website_get_credence_overview." },
          purpose: { type: "string", enum: ["food_ordering", "travel_booking"], description: "Optional; defaults to the partner's own purpose." },
        },
      },
      execute: args => App.page.shareWithPartner(args.partner, args.purpose),
    });
    actions.register({
      name: "check_dishes",
      description: "Check dishes or products a partner listed against the user's dietary constraints, sealed allergies included, inside Credence. Give each one's name as id and its ingredients or allergens as the partner stated them. Returns pass or fail per id only, never the constraints. An item with no ingredients listed is checked against what is given only, so say so.",
      effect: "read",
      inputSchema: {
        type: "object", additionalProperties: false, required: ["items"],
        properties: {
          partner: { type: "string", enum: partners.length ? partners : ["https://unknown.example"], description: "The partner that listed them." },
          items: {
            type: "array", minItems: 1, maxItems: 30,
            items: {
              type: "object", additionalProperties: false, required: ["id"],
              properties: {
                id: { type: "string", maxLength: 60, description: "The dish or product name." },
                ingredients: { type: "array", maxItems: 30, items: { type: "string", maxLength: 60 } },
                tags: { type: "array", maxItems: 10, items: { type: "string", maxLength: 30 }, description: "Diet labels the partner gave, such as vegan." },
              },
            },
          },
        },
      },
      execute: args => App.page.checkDishes(args.partner, args.items),
    });
    actions.register({
      name: "verify_receipts",
      description: "Verify the whole receipt chain now: every entry's hash, its link to the previous entry, and its signature. Returns ok, how many entries were checked, and any failures.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.verify(),
    });
  }
}

export const registerActions = SiteActions.registerActions;
