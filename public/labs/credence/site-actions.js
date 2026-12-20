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
    const sites = App.page ? Object.values(App.page.config.merchants).map(m => m.origin) : [];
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
