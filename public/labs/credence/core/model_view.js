// What a model may see. The user's own assistant reads Credence through these functions
// only, so a sealed claim never enters a model's context: not its value, and not its id
// (an id such as "dietary.allergy.peanut" confirms the claim exists). See
// docs/MODEL-INTEROP.md, "Withheld means never seen".
//
// Plain functions over a snapshot, so they can be tested without a browser.

/**
 * The ids of the sealed claims in a snapshot.
 *
 * :param snap: A Credence snapshot.
 * :return: A Set of claim ids.
 */
export function sealedIds(snap) {
  return new Set(snap.claims.filter(c => c.sensitivity === "sealed").map(c => c.id));
}

/**
 * The assistant's overview, with every trace of sealed claims removed.
 *
 * :param snap: A Credence snapshot.
 * :param label: origin -> site label.
 * :param chainOk: Whether the receipt chain verifies.
 * :param sites: [{label, origin}] the user can pick from.
 * :return: The overview a model may read.
 */
export function modelSafeOverview(snap, label, chainOk, sites) {
  const sealed = sealedIds(snap);
  const visible = id => !sealed.has(id);
  return {
    now: snap.now,
    note: "Sealed claims (for example allergies, health, money) are applied only inside Credence and are never shown to you, not even whether any exist. So never tell the user they have none: absence from this list means only that you cannot see it. If asked about allergies or other private facts, say they are kept sealed, Credence checks them for agents without sending them, and the user can see them on the Your context tab.",
    claims: snap.claims.filter(c => visible(c.id)).map(c => ({
      id: c.id, value: c.value, sensitivity: c.sensitivity, provenance: c.provenance, confidence: c.confidence,
      layer: c.layer, status: c.status, fresh_until: c.expires_at, learned: c.source === "observed" || undefined,
    })),
    travel_layer: { active: snap.travel.active, until: snap.travel.expires_at || null },
    grants: snap.grants.map(g => ({ site: g.label, origin: g.grantee_origin, kinds: g.terms.namespaces, spend_ceiling: g.terms.budget_ceiling, retention: g.terms.retention, tree_path: g.terms.path, expires: g.expires_at, status: g.problem || g.status })),
    sharing_paused: snap.levers.paused,
    levers: snap.levers.rules.filter(r => visible(r.claim_id)).map(r => ({ claim: r.claim_id, site: r.origin === "*" ? "all sites" : label(r.origin), purpose: r.purpose, effect: r.effect })),
    willed: snap.willed.map(w => ({ claim: w.claim_id, site: label(w.origin), purpose: w.purpose, state: w.state })),
    inbox: snap.inbox
      .filter(i => !i.claim_id || visible(i.claim_id))
      .map(i => ({ id: i.id, kind: i.kind, claim: i.claim_id, observed: i.observed, assumption: i.assumption, claims: i.claims?.filter(c => visible(c.id)).map(c => c.id) }))
      .filter(i => i.kind !== "decay" || i.claims.length),
    receipts: {
      count: snap.receipts.length,
      chain_verifies: chainOk,
      latest: snap.receipts.slice(-8).map(r => ({
        seq: r.seq, site: label(r.actor_origin), action: r.action,
        disclosed: (r.claims_disclosed || []).map(d => (typeof d === "string" ? d : d.claim_id)).filter(visible),
        decision: r.decision, retention: r.retention_term,
      })),
    },
    sites,
  };
}

/**
 * A preview a model may read: the same decisions a site would see on the wire. Unknown and
 * sealed ids are answered alike, and ids reached through a wildcard are left out.
 *
 * :param result: Credence.preview(origin, purpose).
 * :param label: origin -> site label.
 * :return: The preview a model may read.
 */
export function modelSafePreview(result, label) {
  return {
    ok: true,
    site: label(result.requester_origin),
    verified: result.verified,
    purpose: result.purpose,
    sealed: "Sealed facts (allergies, health, money limits) never appear here and are never sent to any site. For food, Credence checks the menu against them itself and gives the site only dishes that fit. This preview is complete: answer from it.",
    decisions: result.decisions
      .filter(d => d.decision !== "no_answer" || d.listed)
      .map(d => d.decision === "no_answer"
        ? { claim: d.claim_id, decision: "no_answer", why: "Credence neither confirms nor denies holding this." }
        : { claim: d.claim_id, decision: d.decision, value: d.decision === "disclose" ? d.value : undefined, why: d.explanation }),
  };
}
