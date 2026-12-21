/**
 * The knowledge map: everything Credence holds, as a hierarchy (kind of fact, then the
 * IAB branch where there is one, then the fact), drawn as a sunburst. Each fact's arc is
 * colored by its sharing level; selecting any arc shows which agents can get it.
 *
 * Also: what a profile like this is worth to advertisers, from published figures only.
 */

export const GROUPS = [
  ["dietary", "Food and health"],
  ["budget", "Money"],
  ["sizing", "Sizes"],
  ["location", "Places"],
  ["travel", "Trips"],
  ["interest", "Interests"],
  ["intent", "Shopping for"],
  ["demographic", "About you"],
];

const SUB = {
  dietary: id => (id.startsWith("dietary.allergy.") ? "Allergies" : "Diet"),
  budget: id => (/food/.test(id) ? "Food" : /travel|trip/.test(id) ? "Travel" : /fashion|cloth/.test(id) ? "Clothes" : null),
};

/**
 * The hierarchy of facts: root → group → optional branch → fact.
 *
 * :param claims: The user's own (not derived) claims.
 * :param tax: An indexed taxonomy (byId), or null when it hasn't loaded.
 * :return: The root node {name, children, ...}.
 */
export function buildTree(claims, tax) {
  const root = { key: "root", name: "You", children: [] };
  const known = new Map(GROUPS);
  const order = [...GROUPS.map(([ns]) => ns), ...new Set(claims.map(c => c.namespace).filter(ns => !known.has(ns)))];
  for (const ns of order) {
    const mine = claims.filter(c => c.namespace === ns);
    const group = { key: `g:${ns}`, ns, name: known.get(ns) || ns, children: [], empty: !mine.length };
    const subs = new Map();
    for (const c of mine) {
      let sub = SUB[ns]?.(c.id) || null;
      const iab = /\.iab_(\d+)$/.exec(c.id);
      if (iab && tax) {
        const seg = tax.byId.get(iab[1]) || tax.byId.get(Number(iab[1]));
        if (seg && seg.path.length > 1) sub = seg.path[0];
      }
      const leaf = { key: `c:${c.id}`, claim: c, name: c.id };
      if (!sub) { group.children.push(leaf); continue; }
      if (!subs.has(sub)) { const s = { key: `s:${ns}:${sub}`, ns, name: sub, children: [] }; subs.set(sub, s); group.children.push(s); }
      subs.get(sub).children.push(leaf);
    }
    root.children.push(group);
  }
  return root;
}

const leaves = n => (n.claim ? 1 : n.children?.length ? n.children.reduce((s, k) => s + leaves(k), 0) : 0);

/**
 * Lay the tree out as arcs. Groups without facts get a thin ghost arc, so an empty
 * Credence still shows what it can learn.
 *
 * :return: A list of {node, depth, a0, a1, r0, r1}.
 */
export function layout(root, { rings = [64, 118, 168, 222], gap = 0.012 } = {}) {
  const arcs = [];
  const weight = n => Math.max(leaves(n), n.empty ? 0.6 : 0);
  const total = root.children.reduce((s, g) => s + weight(g), 0) || 1;
  let a = -Math.PI / 2;
  const span = 2 * Math.PI;
  for (const g of root.children) {
    const w = (weight(g) / total) * span;
    arcs.push({ node: g, depth: 1, a0: a + gap, a1: a + w - gap, r0: rings[0], r1: g.empty ? rings[3] : rings[1] });
    let b = a;
    const n = leaves(g) || 1;
    for (const k of g.children) {
      const kw = (leaves(k) / n) * w;
      if (k.claim) {
        arcs.push({ node: k, depth: 3, a0: b + gap, a1: b + kw - gap, r0: rings[1], r1: rings[3] });
      } else {
        arcs.push({ node: k, depth: 2, a0: b + gap, a1: b + kw - gap, r0: rings[1], r1: rings[2] });
        let c = b;
        for (const leaf of k.children) {
          const lw = kw / k.children.length;
          arcs.push({ node: leaf, depth: 3, a0: c + gap, a1: c + lw - gap, r0: rings[2], r1: rings[3] });
          c += lw;
        }
      }
      b += kw;
    }
    a += w;
  }
  return arcs;
}

/**
 * An SVG path for one ring segment.
 */
export function arcPath(cx, cy, { a0, a1, r0, r1 }) {
  if (a1 <= a0) a1 = a0 + 0.001;
  const p = (r, t) => `${(cx + r * Math.cos(t)).toFixed(2)} ${(cy + r * Math.sin(t)).toFixed(2)}`;
  const large = a1 - a0 > Math.PI ? 1 : 0;
  return `M${p(r1, a0)}A${r1} ${r1} 0 ${large} 1 ${p(r1, a1)}L${p(r0, a1)}A${r0} ${r0} 0 ${large} 0 ${p(r0, a0)}Z`;
}

/**
 * What ad platforms and data brokers pay for profiles, from published sources. Each
 * figure says what it measures; none is a price anyone quoted for this profile.
 */
export const VALUE_SOURCES = [
  { amount: "$57", unit: "a year", what: "Meta's average revenue per user worldwide in 2025, almost all of it from ads. US and Canada users bring in several times the average.", source: "Statista, from Meta's filings", url: "https://www.statista.com/statistics/234056/facebooks-average-advertising-revenue-per-user/" },
  { amount: "$1,605", unit: "a year", what: "Modeled value of an average American's profile to Google advertisers in 2025 (median $760), from ad auction prices across 54,000 profiles. An estimate of advertiser demand, not Google's revenue.", source: "Proton", url: "https://proton.me/blog/what-is-your-data-worth-to-google" },
  { amount: "$0.0005", unit: "a person", what: "What brokers charged for age, gender and location. Plain facts are nearly free; intent and health are where the money is.", source: "Financial Times calculator (2013), via Fast Company", url: "https://www.fastcompany.com/2682323/calculate-the-pathetic-amount-your-personal-data-is-worth" },
  { amount: "$0.20", unit: "a record", what: "Price one broker quoted for lists of people with depression or anxiety.", source: "Duke University study (2023), via Gizmodo", url: "https://gizmodo.com/depression-anxiety-brokers-sell-mental-health-data-1850107119" },
];

/** The kinds of signal ad platforms target with, and which namespaces supply each. */
export const SIGNALS = [
  { name: "Purchase intent", ns: ["intent"], weight: "most valuable" },
  { name: "Interests", ns: ["interest"] },
  { name: "Demographics", ns: ["demographic"] },
  { name: "Location", ns: ["location"] },
  { name: "Budget", ns: ["budget"] },
  { name: "Health and diet", ns: ["dietary"], weight: "sensitive" },
  { name: "Sizes and fit", ns: ["sizing"] },
  { name: "Travel plans", ns: ["travel"] },
];

/**
 * Which ad signals this Credence holds.
 *
 * :param claims: The user's own claims.
 * :return: {have: [signal...], missing: [signal...]}.
 */
export function signalCoverage(claims) {
  const nss = new Set(claims.map(c => c.namespace));
  const have = SIGNALS.filter(s => s.ns.some(n => nss.has(n)));
  return { have, missing: SIGNALS.filter(s => !have.includes(s)) };
}
