// The fact taxonomy: Credence's own kinds of fact (diet, allergies, sizes, money, places,
// trips) plus the IAB Tech Lab Audience Taxonomy 1.1 (1,558 standard segments of
// demographics, interests and purchase intent; CC BY 3.0), with a default sharing level
// for each kind.
//
// The three levels:
//   sealed  "Never leaves": stays in this browser; Credence checks it for agents instead.
//   scoped  "Agents you allow": shared only with agents you said yes to.
//   open    "Any trusted agent": any verified agent may use it.
// Every level is still revocable per agent (a block lever) and every shared fact has a
// time limit at the source (share_until), after which no agent gets it.

export const LEVELS = {
  sealed: { name: "Never leaves", short: "Never leaves this browser. Credence checks it for agents instead." },
  scoped: { name: "Agents you allow", short: "Shared only with agents you've allowed, for one transaction." },
  open: { name: "Any trusted agent", short: "Any verified agent may use it." },
};

// Special-category data (health, politics, religion, sexuality, ethnicity, money trouble):
// never shared by default, wherever it appears in the taxonomy.
const SENSITIVE = /medical|health|pharma|condition|symptom|disease|disorder|therap|addiction|pregnan|fertility|politic|religio|spiritual|ethnic|race|sexual|lgbt|gender|debt|bankrupt|loan|insurance|income|net worth|credit|personal finance|weight loss|mental/i;

let loaded = null;

/**
 * Load the IAB segments that ship with Credence.
 *
 * :param fetchJson: (url) => Promise of JSON; defaults to fetching next to this module.
 * :return: A promise of {segments, byId}.
 */
export function loadTaxonomy(fetchJson) {
  loaded ||= (async () => {
    const data = fetchJson ? await fetchJson("taxonomy/iab-audience-1.1.json") : await (await fetch(new URL("./taxonomy/iab-audience-1.1.json", import.meta.url))).json();
    return indexTaxonomy(data);
  })();
  return loaded;
}

/**
 * Index the raw file.
 *
 * :param data: The parsed JSON file.
 * :return: {segments: [{id, parent, branch, path, label, terms}], byId}.
 */
export function indexTaxonomy(data) {
  const segments = data.segments.filter(s => s[3].length).map(([id, parent, branch, path]) => ({ id, parent, branch, path, label: path.at(-1), terms: termsOf(path.at(-1)) }));
  return { segments, byId: new Map(segments.map(s => [s.id, s])), source: data.source, license: data.license };
}

/**
 * The words a segment can be recognized by: "Camping and Hiking Equipment" gives
 * "camping and hiking equipment", "camping", "hiking equipment" and "hiking".
 *
 * :param label: The segment's own name.
 * :return: Lowercase terms of four letters or more.
 */
function termsOf(label) {
  const base = label.toLowerCase();
  const parts = base.split(/\s*(?:,| and | & |\/)\s*/).filter(Boolean);
  const out = new Set([base, ...parts]);
  for (const p of parts) out.add(p.replace(/\s+(equipment|studios|diets|books|services|products|stores|apps|accessories|supplies)$/, ""));
  for (const t of [...out]) if (t.endsWith("s") && t.length > 5) out.add(t.slice(0, -1));
  return [...out].filter(t => t.length >= 4);
}

/**
 * The claim id for a segment.
 *
 * :param seg: A segment.
 * :return: Like "interest.iab_544".
 */
export function segmentClaimId(seg) {
  return `${seg.branch}.iab_${seg.id}`;
}

/**
 * The default sharing level and time limit for a kind of fact.
 *
 * :param id: The claim id.
 * :param path: For an IAB segment, its path; otherwise omitted.
 * :return: {sensitivity, share_days}; share_days null means no limit applies (never leaves).
 */
export function defaultLevel(id, path = []) {
  const text = `${id} ${path.join(" ")}`;
  if (id.startsWith("dietary.allergy.") || id.startsWith("demographic.") || SENSITIVE.test(text)) return { sensitivity: "sealed", share_days: null };
  if (id.startsWith("budget.")) return { sensitivity: "scoped", share_days: 90 };
  if (id.startsWith("sizing.")) return { sensitivity: "open", share_days: 365 };
  if (id.startsWith("intent.")) return { sensitivity: "scoped", share_days: 30 };
  if (id.startsWith("interest.")) return { sensitivity: "scoped", share_days: 180 };
  return { sensitivity: "scoped", share_days: 90 };
}

const INTEREST_CUE = /\b(like|likes|love|loves|enjoy|enjoys|into|interested in|fan of|hobby|hobbies|passionate about|play|plays|follow|follows)\b/;
const INTENT_CUE = /\b(shopping for|looking for|want to buy|wants to buy|planning to buy|plans to buy|in the market for|need a new|needs a new|thinking about buying|saving for)\b/;

/**
 * Find IAB interests and purchase intents in one sentence.
 *
 * :param sentence: Text.
 * :param tax: The loaded taxonomy.
 * :return: A list of claims.
 */
// Words that only signal intent or interest, never a category of their own.
const CUE_WORDS = new Set(["shopping", "shop", "shops", "buy", "buying", "purchase", "looking", "new", "interest", "interests", "interested", "love", "like", "into", "hobby", "hobbies", "fan"]);

export function matchSegments(sentence, tax) {
  if (!tax) return [];
  const t = ` ${sentence.toLowerCase()} `;
  const branch = INTENT_CUE.test(t) ? "intent" : INTEREST_CUE.test(t) ? "interest" : null;
  if (!branch) return [];
  const hits = [];
  for (const seg of tax.segments) {
    if (seg.branch !== branch) continue;
    const term = seg.terms.filter(term => !CUE_WORDS.has(term)).find(term => new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}s?\\b`).test(t));
    if (term) hits.push({ seg, term, score: term.length * 10 + seg.path.length });
  }
  hits.sort((a, b) => b.score - a.score);
  const picked = [];
  for (const h of hits) {
    if (picked.some(p => p.seg.label === h.seg.label || p.term.includes(h.term) || p.seg.id === h.seg.parent || h.seg.id === p.seg.parent)) continue;
    picked.push(h);
    if (picked.length >= 3) break;
  }
  return picked.map(({ seg }) => segmentClaim(seg));
}

/**
 * A claim for a segment, at its default level.
 *
 * :param seg: A segment.
 * :return: The claim fields for upsertClaim.
 */
export function segmentClaim(seg) {
  const id = segmentClaimId(seg);
  const level = defaultLevel(id, seg.path);
  return { id, value: seg.path.length > 1 && seg.branch === "demographic" ? `${seg.path[0]}: ${seg.label}` : seg.label, sensitivity: level.sensitivity, share_days: level.share_days, provenance: "stated", layer: "base", ttl_days: 365, confidence: 1, taxonomy: "iab-audience-1.1", path: seg.path };
}

/**
 * Search segments by name, for the picker.
 *
 * :param tax: The loaded taxonomy.
 * :param query: What the user typed.
 * :param limit: Most results.
 * :return: Matching segments, closest first.
 */
export function searchSegments(tax, query, limit = 12) {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  return tax.segments
    .map(s => ({ s, at: s.label.toLowerCase().indexOf(q), inPath: s.path.join(" ").toLowerCase().includes(q) }))
    .filter(x => x.at >= 0 || x.inPath)
    .sort((a, b) => (a.at < 0) - (b.at < 0) || a.at - b.at || a.s.path.length - b.s.path.length)
    .slice(0, limit)
    .map(x => x.s);
}
