// The trust gate for wrapping a plain (non-agent) website, and the wrapped shop's
// generated agent interface.
//
// The verdict is deterministic: the same page always gets the same verdict. Credence
// wraps a page only after the verdict passes AND the user approves it.
import { sha256Hex } from "./receipts.js";
import { checkItems } from "./policy.js";

/**
 * Run the deterministic checks on a fetched page.
 *
 * :param html: The page's HTML text.
 * :param pageUrl: Where it was fetched from.
 * :return: A promise of {pass, checks: [{id, label, pass, detail}], hash, catalog}.
 */
export async function trustVerdict(html, pageUrl) {
  const url = new URL(pageUrl);
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  const checks = [];
  const add = (id, label, pass, detail) => checks.push({ id, label, pass, detail });

  add("https", "Served over HTTPS", url.protocol === "https:" || loopback, url.protocol === "https:" ? "HTTPS." : loopback ? "Local test address (allowed for development only)." : "Plain HTTP: anyone on the network could change it.");

  const credentialInputs = [...html.matchAll(/<input\b[^>]*>/gi)].map(m => m[0]).filter(tag => /type\s*=\s*["']?password/i.test(tag) || /(name|autocomplete|id)\s*=\s*["'][^"']*(pass|card|cc-|cvc|cvv|ssn|otp|pin)\b/i.test(tag));
  add("no_credentials", "Asks for no passwords, card numbers or one-time codes", credentialInputs.length === 0, credentialInputs.length ? `${credentialInputs.length} credential field(s) found.` : "No credential fields.");

  const actions = [...html.matchAll(/<form\b[^>]*\baction\s*=\s*["']([^"']+)["']/gi)].map(m => m[1]);
  const offsite = actions.filter(a => { try { return new URL(a, url).origin !== url.origin; } catch { return true; } });
  add("forms_same_origin", "Forms send only to the shop itself", offsite.length === 0, offsite.length ? `Sends to ${offsite.map(a => new URL(a, url).host).join(", ")}.` : "No form sends data elsewhere.");

  const scripts = [...html.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi)].map(m => m[1]);
  const thirdParty = scripts.filter(s => { try { return new URL(s, url).origin !== url.origin; } catch { return true; } });
  add("no_third_party_scripts", "Loads no third-party scripts", thirdParty.length === 0, thirdParty.length ? `Loads ${thirdParty.map(s => new URL(s, url).host).join(", ")}.` : "No third-party scripts.");

  const catalog = extractCatalog(html);
  add("catalog", "Has a product list Credence can read", catalog.length > 0, catalog.length ? `${catalog.length} products found.` : "No products found.");

  const label = (html.match(/<title>([^<]{1,80})<\/title>/i) || [, url.host])[1].trim();
  return { pass: checks.every(c => c.pass), checks, hash: await sha256Hex(html), catalog, label, origin: url.origin, url: url.href };
}

/**
 * Read products from plain HTML: elements with data-sku, data-name and data-price, and
 * optional data-tags and data-contains (comma-separated).
 *
 * :param html: The page's HTML text.
 * :return: The products.
 */
export function extractCatalog(html) {
  const items = [];
  for (const m of html.matchAll(/<[a-z]+\b[^>]*\bdata-sku\s*=\s*["']([^"']+)["'][^>]*>/gi)) {
    const tag = m[0];
    const attr = name => (tag.match(new RegExp(`data-${name}\\s*=\\s*["']([^"']*)["']`, "i")) || [])[1];
    const price = Number(attr("price"));
    const name = attr("name");
    if (!name || !Number.isFinite(price)) continue;
    const list = v => (v ? v.split(",").map(s => s.trim()).filter(Boolean) : []);
    items.push({ id: m[1], name, price, tags: list(attr("tags")), contains: list(attr("contains")) });
  }
  return items;
}

/**
 * The wrap panel on the Credence page: verdict, approval, generated interface.
 */
export class TrustGate {
  /**
   * :param page: The App page object (credence, render, label).
   * :param container: Where the panel draws.
   */
  constructor(page, container) {
    this.page = page;
    this.container = container;
    this.verdict = null;
  }

  /**
   * Fetch a page and show its verdict.
   *
   * :param address: The page address.
   * :return: A promise of the verdict, or {ok: false, reason}.
   */
  async check(address) {
    const result = await this.page.checkWrap(address);
    this.draw(result);
    return result;
  }

  draw(result) {
    const c = this.container;
    c.replaceChildren();
    const el = (tag, text = "", cls = "") => { const n = document.createElement(tag); if (text) n.textContent = text; if (cls) n.className = cls; return n; };
    if (!result.ok) { c.append(el("p", result.reason, "verify bad")); return; }
    const v = result.verdict;
    const panel = el("article", "", `card verdict ${v.pass ? "pass" : "fail"}`);
    panel.append(el("h3", `Trust verdict for ${v.label}: ${v.pass ? "passes" : "fails"}`));
    panel.append(el("p", `${v.url} · page fingerprint ${v.hash.slice(0, 12)}`, "muted mono"));
    const ul = el("ul", "", "checks");
    for (const check of v.checks) ul.append(el("li", `${check.pass ? "✓" : "✗"} ${check.label}: ${check.detail}`, check.pass ? "ok" : "bad"));
    panel.append(ul);
    if (!v.pass) {
      panel.append(el("p", "Credence refuses to wrap this page. The failing checks are listed above.", "verify bad"));
      c.append(panel);
      return;
    }
    const wrapped = this.page.snap?.wrapped?.[v.origin];
    if (!wrapped || wrapped.hash !== v.hash) {
      const approve = el("button", "Approve and wrap this shop");
      approve.type = "button";
      approve.addEventListener("click", async () => { await this.page.approveWrap(v); this.draw(await this.page.checkWrap(v.url)); });
      panel.append(el("p", "If you approve, Credence treats this shop as verified, gives it a small grant (dietary filtering, $25 per order) and builds an agent interface for it. Nothing is sent to the shop: it has no agent to talk to."), approve);
      c.append(panel);
      return;
    }
    c.append(panel, this.interfacePanel(v, wrapped, el));
  }

  interfacePanel(v, wrapped, el) {
    const box = el("article", "", "card wrapped-ui");
    box.append(el("h3", `Generated agent interface: ${wrapped.label}`));
    box.append(el("p", "Products read from the plain page, filtered here against your dietary claims (sealed ones included). Orders go through your grant and receipts like any agent merchant.", "muted"));
    const list = el("ul", "", "wrapped-products");
    for (const item of wrapped.view) {
      const li = el("li", "", item.pass ? "" : "excluded");
      li.append(el("span", `${item.name} — $${item.price.toFixed(2)}`));
      if (item.pass) {
        const b = el("button", "Order");
        b.type = "button";
        b.addEventListener("click", async () => {
          const r = await this.page.orderWrapped(v.origin, item.id);
          li.append(el("small", r.ok && r.decision === "allow" ? ` Ordered (demo): ${r.authorization}` : ` ${r.explanation || r.reason || r.decision}`, "muted"));
        });
        li.append(b);
      } else {
        li.append(el("small", " doesn't meet your constraints", "muted"));
      }
      list.append(li);
    }
    box.append(list);
    return box;
  }
}

/**
 * Filter a wrapped catalog for display.
 *
 * :param state: The Credence state.
 * :param catalog: Products.
 * :param now: A Date.
 * :return: Products with pass flags.
 */
export function wrappedView(state, catalog, now) {
  const { results } = checkItems(state, catalog, now);
  return catalog.map(item => ({ ...item, pass: results.find(r => r.id === String(item.id))?.pass ?? false }));
}
