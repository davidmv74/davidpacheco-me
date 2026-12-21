// The setup conversation: a few questions that build the visitor's Credence as they answer.
//
// It runs in plain code, with no AI model and no key: chips for the common answers, and a
// small parser for typed sentences such as "I'm allergic to shellfish" or "shoe size US 9".
// Every fact it saves goes through Credence's own upsertClaim, with a sensible default for
// how far it may travel (kept home, agents you allow, or any trusted agent).

const ALLERGENS = {
  peanut: ["peanut", "peanuts"],
  tree_nut: ["tree nut", "tree nuts", "nuts", "almond", "almonds", "cashew", "cashews", "walnut", "walnuts"],
  shellfish: ["shellfish", "shrimp", "prawn", "prawns", "crab", "lobster"],
  lactose: ["lactose", "dairy", "milk"],
  gluten: ["gluten", "wheat", "celiac", "coeliac"],
  egg: ["egg", "eggs"],
  soy: ["soy", "soya"],
  sesame: ["sesame"],
  fish: ["fish"],
};
import { defaultLevel, matchSegments } from "./taxonomy.js";

const DIETS = ["vegan", "vegetarian", "pescatarian", "halal", "kosher"];
const SIZES = ["xs", "s", "m", "l", "xl", "xxl"];

/**
 * A claim as Credence stores it, with a default reach for its kind.
 *
 * :param id: namespace.key.
 * :param value: The value.
 * :param sensitivity: open, scoped or sealed.
 * :param extra: Other fields, such as currency or ttl_days.
 * :return: The claim fields for upsertClaim.
 */
function claim(id, value, sensitivity, extra = {}) {
  const level = defaultLevel(id);
  return { id, value, sensitivity: sensitivity || level.sensitivity, share_days: level.share_days, provenance: "stated", layer: "base", ttl_days: 365, confidence: 1, ...extra };
}

/**
 * Find the facts in a typed sentence.
 *
 * :param text: What the visitor typed.
 * :return: A list of claims; empty when nothing was understood.
 */
export function parseFacts(text, tax = null) {
  const t = ` ${String(text || "").toLowerCase().replace(/[’']/g, "'")} `;
  const out = [];
  for (const d of DIETS) if (new RegExp(`\\b${d}\\b`).test(t)) { out.push(claim("dietary.pattern", d, "scoped", { ttl_days: 180 })); break; }
  const allergyContext = /(allerg|intoleran|can't (eat|have)|cannot (eat|have)|no |avoid|celiac|coeliac)/.test(t);
  if (allergyContext) {
    const intolerant = /intoleran|sensitiv/.test(t);
    for (const [key, words] of Object.entries(ALLERGENS)) {
      if (words.some(w => new RegExp(`\\b${w}\\b`).test(t))) out.push(claim(`dietary.allergy.${key}`, intolerant ? "intolerance" : "allergy", "sealed"));
    }
  }
  const home = t.match(/\b(?:live|lives|living|based) in ([a-z .,'-]{2,40}?)(?:[.!;]| and | with |$)/);
  if (home) out.push(claim("location.home", titleCase(home[1].trim().replace(/,$/, "")), "scoped", { ttl_days: 180 }));
  const shoe = t.match(/\bshoes?(?: size)?(?: is| are)?\s*((?:us|uk|eu)\s*)?(\d{1,2}(?:\.5)?)\b/);
  if (shoe) out.push(claim("sizing.shoe", `${(shoe[1] || "US ").trim().toUpperCase()} ${shoe[2]}`.trim(), "open"));
  const shirtAlt = t.match(/\bsize (xxl|xl|xs|s|m|l)\b[^.]{0,20}\b(?:shirt|top|tee)/);
  const shirt = shirtAlt || t.match(/\b(?:shirt|top|t-shirt|tee)s?(?: size)?(?: is| are)?\s*(xxl|xl|xs|s|m|l)\b/);
  if (shirt) out.push(claim("sizing.shirt", shirt[1].toUpperCase(), "open"));
  const food = t.match(/(?:food|lunch|dinner|meal|order)[^$\d]{0,30}\$?\s?(\d{1,4})\b|\$\s?(\d{1,4})[^.]{0,30}(?:food|lunch|dinner|meal)/);
  if (food) out.push(claim("budget.food.order_ceiling", Number(food[1] || food[2]), "scoped", { currency: "USD", ttl_days: 90 }));
  const trip = t.match(/(?:trip|travel|hotel)[^$\d]{0,30}\$?\s?(\d{2,5})\b/);
  if (trip) out.push(claim("budget.travel.trip_ceiling", Number(trip[1]), "scoped", { currency: "USD", ttl_days: 90 }));
  for (const part of String(text || "").split(/(?<=[.!?;])\s+|\n+/)) out.push(...matchSegments(part, tax));
  return out;
}

/**
 * :param s: Text.
 * :return: Each word capitalized, two-letter state codes upper-cased.
 */
function titleCase(s) {
  return s.split(/\s+/).map(w => (/^[a-z]{2}$/.test(w) && s.includes(",") && s.indexOf(w) > s.indexOf(",")) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1)).join(" ");
}

/**
 * The questions, in order. Each one is skipped when Credence already has its answer.
 *
 * pick(answer) turns a chip into claims; null means "nothing to save".
 */
export const QUESTIONS = [
  {
    id: "diet", has: ids => ids.has("dietary.pattern"),
    ask: "Let's set up your Credence. It takes about a minute, and every answer stays in this browser. First: how do you eat?",
    chips: ["Vegan", "Vegetarian", "Pescatarian", "Halal", "Kosher", "Anything"],
    pick: a => (a === "Anything" ? [] : [claim("dietary.pattern", a.toLowerCase(), "scoped", { ttl_days: 180 })]),
  },
  {
    id: "allergy", has: ids => [...ids].some(id => id.startsWith("dietary.allergy.")),
    ask: "Any allergies or intolerances? Pick as many as apply, then press Done. These are kept home: Credence checks menus for agents, so the allergy itself is never sent.",
    chips: ["Peanut", "Tree nuts", "Shellfish", "Dairy", "Gluten", "Egg", "Soy", "Sesame"], multi: true, done: "Done", none: "None",
    pick: a => parseFacts(`allergic to ${a}`),
  },
  {
    id: "home", has: ids => ids.has("location.home"),
    ask: "Which city do you live in? Food and travel agents you allow can use it, for one order at a time.",
    placeholder: "e.g. Cambridge, MA", chips: ["Skip"],
    pick: a => (a === "Skip" ? [] : [claim("location.home", titleCase(a.trim()), "scoped", { ttl_days: 180 })]),
  },
  {
    id: "shirt", has: ids => ids.has("sizing.shirt"),
    ask: "What shirt size do you wear? Sizes are open: any trusted shop's agent may use them.",
    chips: ["XS", "S", "M", "L", "XL", "XXL", "Skip"],
    pick: a => (a === "Skip" ? [] : [claim("sizing.shirt", a, "open")]),
  },
  {
    id: "shoe", has: ids => ids.has("sizing.shoe"),
    ask: "And your shoe size?",
    placeholder: "e.g. US 9.5", chips: ["Skip"],
    pick: a => (a === "Skip" ? [] : parseFacts(`shoe size ${a}`).filter(c => c.id === "sizing.shoe")),
  },
  {
    id: "budget", has: ids => ids.has("budget.food.order_ceiling"),
    ask: "Last one. How much may a food agent spend on an order without asking you first? Credence enforces this, and the agent is never told the number.",
    chips: ["$20", "$40", "$60", "Always ask me"],
    pick: a => (a === "Always ask me" ? [] : [claim("budget.food.order_ceiling", Number(a.replace(/\D/g, "")), "scoped", { currency: "USD", ttl_days: 90 })]),
  },
];

/**
 * How far a saved fact may travel, in one sentence.
 *
 * :param c: A claim.
 * :return: The sentence.
 */
export function reachOf(c) {
  if (c.sensitivity === "sealed") return "Never leaves this browser. Credence checks it for agents instead.";
  if (c.id.startsWith("budget.")) return "Credence uses it to approve spending; agents aren't told it.";
  if (c.sensitivity === "scoped") return "Shared only with agents you allow, for one transaction.";
  return "Any trusted agent may use it.";
}

/**
 * What Credence would ask the visitor when agents asked for a fact it didn't have.
 */
export const UNANSWERED_ASK = {
  "dietary.pattern": { what: "how you eat", question: "diet" },
  "location.current": { what: "where to deliver", question: "home" },
  "location.home": { what: "your home city", question: "home" },
  "location.delivery_instructions": { what: "delivery instructions", placeholder: "e.g. leave at the front door", id: "location.delivery_instructions", sensitivity: "scoped" },
  "budget.food.order_ceiling": { what: "a spending limit for food orders", question: "budget" },
  "budget.travel.trip_ceiling": { what: "a spending limit for trips", placeholder: "e.g. 600", id: "budget.travel.trip_ceiling", sensitivity: "scoped", number: true },
  "travel.destination": { what: "where you're traveling next", placeholder: "e.g. Chicago, IL", id: "travel.destination", sensitivity: "open" },
};

/**
 * Find facts in a pasted block, such as an AI assistant's saved memory: each sentence or
 * line is read on its own, and a later fact with the same id replaces an earlier one.
 *
 * :param text: The pasted text.
 * :return: A list of {claim, source} with the sentence each came from.
 */
export function parseMemory(text, tax = null) {
  const found = new Map();
  for (const line of String(text || "").split(/\n+|(?<=[.!?])\s+/)) {
    const clean = line.replace(/^[\s\-*•\d.)]+/, "").trim();
    if (!clean) continue;
    for (const c of parseFacts(clean, tax)) found.set(c.id, { claim: c, source: clean.slice(0, 140) });
  }
  return [...found.values()];
}
