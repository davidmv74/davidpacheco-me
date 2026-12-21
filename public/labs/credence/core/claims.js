// Claims: typed, individually addressable statements about the user, each with
// provenance, confidence, freshness, TTL, sensitivity and layer.
//
// Everything here is plain, deterministic code over a state object. Nothing here calls a
// model.
import { clone } from "./canonical.js";

export const DAY_MS = 86_400_000;
export const SENSITIVITIES = ["open", "scoped", "sealed"];
export const PROVENANCES = ["stated", "confirmed", "inferred"];
export const LAYERS = ["base", "travel"];
export const STATUSES = ["active", "decayed", "contradicted", "revoked"];

/**
 * When a claim stops being fresh.
 *
 * :param claim: A stored claim.
 * :return: The expiry time in ms since the epoch.
 */
export function expiresAt(claim) {
  return Date.parse(claim.confirmed_at) + Number(claim.ttl_days) * DAY_MS;
}

/**
 * Whether the travel layer is on at a given time.
 *
 * :param state: The Credence state.
 * :param now: A Date.
 * :return: True when the layer is active and not past its end.
 */
export function travelActive(state, now) {
  const layer = state.layers?.travel;
  return Boolean(layer?.active) && (!layer.expires_at || Date.parse(layer.expires_at) > now.getTime());
}

/**
 * The claims as a reader sees them right now: TTL decay computed at read time, travel
 * claims only while their layer is on, and the derived location.current, which the
 * travel layer shadows.
 *
 * :param state: The Credence state.
 * :param now: A Date.
 * :return: A list of claim views, each with an effective "status" and "expires_at".
 */
export function effectiveClaims(state, now) {
  const travelOn = travelActive(state, now);
  const views = state.claims.map(stored => {
    const claim = clone(stored);
    claim.expires_at = new Date(expiresAt(stored)).toISOString();
    if (claim.status === "active" && expiresAt(stored) <= now.getTime()) {
      claim.status = "decayed";
    }
    if (claim.layer === "travel" && !travelOn) {
      claim.status = claim.status === "active" ? "inactive" : claim.status;
    }
    return claim;
  });
  const home = views.find(c => c.id === "location.home");
  const destination = views.find(c => c.id === "travel.destination");
  if (home) {
    const shadowed = travelOn && destination && destination.status === "active";
    const source = shadowed ? destination : home;
    views.push({
      id: "location.current",
      namespace: "location",
      key: "current",
      value: source.value,
      provenance: source.provenance,
      confidence: source.confidence,
      sensitivity: "scoped",
      ...(source.share_until ? { share_until: source.share_until } : {}),
      confirmed_at: source.confirmed_at,
      ttl_days: source.ttl_days,
      expires_at: source.expires_at,
      layer: shadowed ? "travel" : "base",
      status: source.status,
      derived: true,
      derived_from: source.id,
      _note: shadowed ? "The travel layer shadows location.home." : "Base layer: location.home.",
    });
  }
  return views;
}

/**
 * Expand requested claim ids, which may end in ".*", against the known claims.
 *
 * :param ids: Requested ids such as "dietary.*" or "sizing.shoe".
 * :param views: The effective claims.
 * :return: The matching claim ids, in request order, without duplicates. Unknown exact ids
 *   are kept so the caller gets a "not_found" answer for them.
 */
export function expandIds(ids, views) {
  const out = [];
  for (const id of ids) {
    if (id.endsWith(".*")) {
      const prefix = id.slice(0, -1);
      for (const view of views) if (view.id.startsWith(prefix) && !out.includes(view.id)) out.push(view.id);
    } else if (!out.includes(id)) {
      out.push(id);
    }
  }
  return out;
}

/**
 * Check a claim edit from the page before it is stored.
 *
 * :param claim: The proposed claim.
 * :return: null when valid, or {ok: false, reason, field}.
 */
export function checkClaim(claim) {
  if (!/^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/.test(claim.id || "")) return { ok: false, reason: "The id must look like namespace.key, in lowercase.", field: "id" };
  if (claim.value === undefined || claim.value === null || String(claim.value).trim() === "") return { ok: false, reason: "A claim needs a value.", field: "value" };
  if (!SENSITIVITIES.includes(claim.sensitivity)) return { ok: false, reason: "Sensitivity must be open, scoped or sealed.", field: "sensitivity" };
  if (!PROVENANCES.includes(claim.provenance)) return { ok: false, reason: "Provenance must be stated, confirmed or inferred.", field: "provenance" };
  if (!LAYERS.includes(claim.layer)) return { ok: false, reason: "Layer must be base or travel.", field: "layer" };
  const ttl = Number(claim.ttl_days);
  if (!Number.isFinite(ttl) || ttl < 1 || ttl > 3650) return { ok: false, reason: "TTL must be between 1 and 3650 days.", field: "ttl_days" };
  const confidence = Number(claim.confidence);
  if (!Number.isFinite(confidence) || confidence < 0 || confidence > 1) return { ok: false, reason: "Confidence must be between 0 and 1.", field: "confidence" };
  return null;
}
