// Credence bridge adapter (credence-context/v1.1): paste this into any agentic website to
// ask a visitor's Credence for context. No dependencies, one file, ES module.
//
//   import { CredenceAdapter } from "./credence-adapter.js";
//   const credence = new CredenceAdapter("https://davidpacheco.me/labs/credence/bridge/action-bridge.html");
//   button.addEventListener("click", async () => {
//     await credence.connect();                        // must run inside the click
//     const ctx = await credence.resolve("food_ordering");
//     // ctx.disclosed: {claim_id: {value, provenance, confidence, confirmed_at, retention_term}}
//     // ctx.withheld: [{claim_id, reason}]   ctx.no_answer: [ids]   ctx.local_filter?.allowed
//   });
//   await credence.noteInteraction("f01");           // when the visitor adds an item to the cart
//   const auth = await credence.authorize([{ id: "f01", quantity: 1 }]);
//   // auth.decision: "allow" (auth.authorization) | "deny" (auth.reason); escalations are
//   // decided by the user in the Credence window before this resolves.
//
// Rules of the contract (see CONTEXT-CONTRACT.md):
// - Keep what you learn no longer than each envelope's retention_term.
// - no_answer means nothing: a sealed claim and a missing one look the same.
// - Prices come from your published catalog.json, which Credence reads itself.
// - Credence takes your origin from the browser, never from your request.

const PROTOCOL = "nsdeploy-actions-v1";

export class CredenceAdapter {
  /**
   * :param bridgeUrl: The Credence bridge page, e.g. https://<credence>/bridge/action-bridge.html.
   */
  constructor(bridgeUrl) {
    this.bridgeUrl = bridgeUrl;
    this.origin = new URL(bridgeUrl).origin;
    this.port = null;
    this.popup = null;
    this.seq = 0;
    this.pending = new Map();
    this.queue = Promise.resolve();
  }

  /** Whether the Credence window is open and connected. */
  get connected() {
    return Boolean(this.port && this.popup && !this.popup.closed);
  }

  /**
   * Open the Credence window and connect. Call it from a click handler.
   *
   * :return: A promise that resolves once connected.
   */
  connect() {
    if (this.connected) return Promise.resolve();
    const popup = window.open(this.bridgeUrl, "credence-window", "popup,width=460,height=760");
    if (!popup) return Promise.reject(new Error("The browser blocked the Credence window. Allow pop-ups, then click again."));
    this.popup = popup;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { window.removeEventListener("message", receive); reject(new Error("Credence did not answer.")); }, 20000);
      const receive = event => {
        if (event.source !== popup || event.origin !== this.origin || event.data?.protocol !== PROTOCOL || event.data?.type !== "ready") return;
        window.removeEventListener("message", receive);
        clearTimeout(timer);
        const channel = new MessageChannel();
        this.port = channel.port1;
        this.port.onmessage = ({ data }) => {
          const p = this.pending.get(data?.id);
          if (!p) return;
          this.pending.delete(data.id);
          clearTimeout(p.timer);
          if (data.ok) p.resolve(data.value);
          else p.reject(new Error(data.error));
        };
        popup.postMessage({ protocol: PROTOCOL, type: "connect" }, this.origin, [channel.port2]);
        resolve();
      };
      window.addEventListener("message", receive);
    });
  }

  /**
   * Run one Credence operation. Calls run one at a time.
   *
   * :param name: The operation.
   * :param args: Its arguments.
   * :return: A promise of Credence's answer.
   */
  call(name, args = {}) {
    const run = () => new Promise((resolve, reject) => {
      if (!this.connected) { reject(new Error("Credence is not connected.")); return; }
      const id = ++this.seq;
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error("Credence did not answer in time.")); }, 240000);
      this.pending.set(id, { resolve, reject, timer });
      this.port.postMessage({ id, type: "execute", name, args, requestId: `${Date.now().toString(36)}-${id}`, slyData: {} });
    });
    const next = this.queue.then(run, run);
    this.queue = next.catch(() => {});
    return next;
  }

  /** Context for one purpose: envelopes, withheld reasons, no_answer, retention. */
  resolve(purpose) { return this.call("resolve_context", { purpose }); }

  /** Pass or fail per item against the visitor's constraints, which are never sent. */
  checkItems(items) { return this.call("check_items", { items }); }

  /** Authorize an order by item id from your catalog. Merchants on the user's grant only. */
  authorize(items, gift = false) { return this.call("authorize_purchase", { items, gift }); }

  /** Tell Credence the visitor added an item to the cart. You learn nothing back. */
  noteInteraction(itemId, size) { return this.call("note_interaction", { kind: "added_to_cart", item_id: itemId, size }); }

  /** Close the Credence window. */
  close() {
    this.popup?.close();
    this.port?.close();
    this.port = null;
  }
}
