# The Credence context contract (credence-context/v1.2)

A small convention any agentic website can adopt in under an hour to ask a visitor's
context layer about the visitor, instead of asking the visitor the same questions again.
Credence implements it; the contract is the part meant to be shared. It is the context
half of the mandate stack: AP2-style standing authority (ceilings, expiry, revocation)
pointed at *information* as well as spending (see `docs/PRIOR-ART.md`).

Published at `CONTEXT-CONTRACT.md` in the repository and served with the Credence site
at `docs/context-contract.md`. Adapters: `sites/credence/docs/adapters/`.

## 1. Declare what context you can use

Put a `credence` block in your site's `agent-manifest.json` (next to `networks`). It is a
declaration for people and agents reading your site: what you will ask for and why. It
grants nothing. The user's policy decides every answer whatever you declare, and asking
for less than the declaration is always fine.

```json
"credence": {
  "contract": "credence-context/v1.2",
  "purposes": ["food_ordering"],
  "claims": ["dietary.*", "location.current", "location.delivery_instructions"],
  "max_sensitivity": "scoped",
  "retention_requested": "transaction_only",
  "catalog": "catalog.json"
}
```

- **purposes**: from Credence's public vocabulary: `food_ordering`, `fashion_shopping`,
  `travel_booking`, `general` (read the current list with `get_public_profile`).
- **claims**: claim ids or `namespace.*`. Namespaces today: `dietary`, `sizing`, `budget`,
  `location`, `travel`.
- **max_sensitivity**: `open` or `scoped`. Never `sealed`: sealed claims never leave.
- **retention_requested**: how long you want to keep what you learn. The user's grant
  decides; the answer tells you the term that applies.
- **catalog**: your published catalog, on your own origin. Credence filters it locally
  against sealed constraints and prices purchases from it, never from what an agent says.

## 2. Claims

A claim is one typed statement about the user:

```json
{
  "id": "dietary.pattern", "namespace": "dietary", "key": "pattern", "value": "vegan",
  "provenance": "stated | confirmed | inferred", "confidence": 1.0,
  "sensitivity": "open | scoped | sealed",
  "confirmed_at": "2026-12-20T00:00:00Z", "ttl_days": 180,
  "layer": "base | travel", "status": "active | decayed | contradicted | revoked"
}
```

- **open**: may go to any verified site. **scoped**: only to a site whose grant covers the
  namespace. **sealed**: never sent; Credence applies it locally and answers pass or fail.
- A claim past `confirmed_at + ttl_days` is **decayed** and withheld until the user
  re-confirms it. A **layer** (such as travel) shadows base claims while it is on.
- Claims Credence **learned** from the user's browsing are `inferred` and stay home until
  the user confirms them (or switches them on for you).

## 3. Grants: a narrowing tree with retention

Standing authority for one origin, in AP2 Intent Mandate vocabulary where one exists:
namespaces, a per-order `budget_ceiling` with `currency`, `expires_at`, `status`
(`active | revoked | expired`), and a mandatory **`retention`**: `transaction_only`
(the default) or `days:N`.

Grants form a tree: the user's global terms, then a branch per category of site (food,
fashion, travel...), then your leaf. A leaf can only narrow its branch. The tightest term
along the path applies. Inside the grant there are no prompts; past its edges the user
gets exactly one question (approve once, approve and raise, deny).

## 4. Operations

| Operation | Runs | Returns |
| --- | --- | --- |
| `get_public_profile` | hidden frame | What the layer is, purposes, operations, privacy and retention terms, signing key. No claim values. |
| `resolve_context {purpose}` | the user's Credence window | `disclosed`, `withheld`, `no_answer`, `retention_term`, and for food ordering `local_filter`. |
| `check_items {items}` | the user's Credence window | Pass or fail per item id. |
| `authorize_purchase {items, gift}` | the user's Credence window | `allow` with an authorization code, `escalate` (the user decides), or `deny` with a reason. |
| `note_interaction {kind, item_id, size?}` | the user's Credence window | `ok`. Tells Credence the visitor added an item to the cart; Credence files an unconfirmed observation. You learn nothing back from it. |
| `ask_steward {questions, purpose?}` | the user's Credence window | Steward-compatible: up to 12 questions of kind `allergen_conflict`, `diet_fit` or `within_budget`, each answered `yes`, `no`, `unknown` or `withheld`, with a `reference`. Allergen answers need a verified site; diet and budget answers need a live grant covering `dietary` or `budget`. Never the list or the cap. |

**The other direction.** Credence's own assistant can call other agent sites for the user
(partner sites). Before each call, the policy engine decides what that site may learn
under its grant (`share_with_partner`, a page action), and the assistant's request carries
only that text. Sealed claims never enter it; Credence checks the partner's dishes itself
(`check_dishes`). Each handoff writes a receipt naming the partner. A partner with no
grant gets nothing, and Credence never sends a budget to an arbiter.

The caller's origin comes from the browser (`postMessage` origin), never from the request.

### What a `resolve_context` answer looks like

```json
{
  "contract": "credence-context/v1.2",
  "verified": true,
  "purpose": "food_ordering",
  "disclosed": {
    "dietary.pattern": { "value": "vegan", "provenance": "stated", "confidence": 1,
                         "confirmed_at": "2026-12-20T00:00:00Z", "retention_term": "transaction_only" }
  },
  "withheld": [ { "claim_id": "budget.food.order_ceiling", "reason": "namespace_not_granted" } ],
  "no_answer": [],
  "no_answer_note": "No answer for these ids. Credence neither confirms nor denies that it holds them.",
  "retention_term": "transaction_only",
  "local_filter": { "allowed": ["f01", "f05"], "excluded": [ { "id": "f02", "reason_code": "fails_your_constraints" } ] },
  "standing_authority": { "spend_ceiling": 40, "currency": "USD", "retention_term": "transaction_only" }
}
```

- **Disclosed claims are envelopes, never bare values**: value, provenance, confidence,
  `confirmed_at`, and the `retention_term` you accepted. Grade the fact before you use it
  (an inferred size is not a stated one) and keep it no longer than the term.
- **`no_answer` is neither-confirm-nor-deny.** A sealed claim and a claim that does not
  exist get the same answer, byte for byte. Ids reached through a wildcard are simply
  absent. Do not read anything into either.
- **Withheld reasons**, only for claims you are entitled to know exist:
  `requester_unverified`, `no_grant`, `grant_revoked`, `grant_expired`,
  `namespace_not_granted`, `above_sensitivity_ceiling`, `decayed`, `layer_inactive`,
  `unconfirmed_observation`, `lever_blocked`, `paused`. Escalations: `pending_approval`.

Decision order: requester verification, grant coverage, sensitivity, freshness. The user
can also switch any claim off for your site or a purpose, pause all sharing ("go dark"),
or hand you one claim once for one purpose (a willed disclosure, spent on first use).

## 5. Receipts

Every answer appends `{seq, ts, actor_origin, action, claims_disclosed, purpose, decision,
retention_term, details, prev_hash, hash, signature}` to the user's log. `claims_disclosed`
holds the same envelopes you received. `hash` is SHA-256 over the canonical JSON entry
(sorted keys, without `hash` and `signature`) followed by `prev_hash`; `signature` is
ECDSA P-256 (SHA-256) over the hash bytes, with a key generated in the user's browser.
The user can export everything and verify it offline (`node tools/verify_export.mjs`),
pinning the key fingerprint they hold, without trusting the Credence site.

## 6. Adopting it

Three ways in, from least to most work (all in `sites/credence/docs/adapters/`):

1. **Page button (recommended).** Copy `bridge-adapter.js`. A "Use my Credence" button
   calls `CredenceAdapter.connect()` in its click handler, then `resolve("food_ordering")`,
   `authorize([...])` and `noteInteraction(...)`. It opens the user's Credence window on
   Credence's origin and speaks the runtime's `nsdeploy-actions-v1` protocol to its bridge.
2. **Agent to agent.** Add Credence's network URL to your network's `tools` and to
   `allowed_peers` (`network-snippet.hocon`). Your assistant can then ask Credence's
   assistant what it is and how to ask it; values still flow only through the window.
3. **MCP.** `mcp-tools.json` holds the same operations as MCP tool definitions. The live
   Credence deployment is a static site with no MCP server (`agent-mcp.json` says
   `available: false`), so today this is a schema for hosts that run their own facade.

## What this is not

Policy enforcement plus audit receipts. Not encryption, not zero-knowledge. Receipts prove
who was told what and on what terms; they cannot stop a site from inferring things from
what it was told, or from keeping it longer than it promised. Raise the cost, log what can
be logged, never claim zero.

## Changelog

The contract is versioned like a spec: `credence-context/MAJOR.MINOR`. A minor version only
adds; a major version may change what an existing field means.

- **v1.2 additions (2026-12-21), still only adding.** Ask first: a visitor's own Credence
  starts with no grants. A verified agent without one gets facts marked for any trusted
  agent, plus `consent: {status: "pending" | "declined", note}`; the user answers allow once
  (a single-use grant within the hour), allow for 90 days, or no, and the agent asks again.
  New reasons `grant_used` and `share_window_ended` (each fact carries its own
  `share_until`, after which no agent gets it). Credence counts facts agents named that it
  doesn't hold, so it can ask the user about them; sealed facts never count. Interest and
  purchase-intent claims use the IAB Audience Taxonomy 1.1 (`interest.iab_<id>`,
  `intent.iab_<id>`, `demographic.iab_<id>`).
- **v1.2 (2026-12-20).** Adds `ask_steward`, answering Steward's three question kinds in
  Steward's own format, and partner sites: Credence's assistant tells other agent sites
  only what their grant allows, with a `share_with_partner` receipt. No existing field
  changed.
- **v1.1 (2026-12-20).** Disclosed claims are provenance envelopes (`value` stays where it
  was, so v1 readers keep working). Adds `no_answer` and `no_answer_note`
  (neither-confirm-nor-deny for sealed and unknown ids; sealed ids are no longer listed as
  withheld), `retention_term` on answers and grants, the narrowing grant tree, the
  `note_interaction` operation, optional `claim_ids` on `resolve_context`, the reasons
  `above_sensitivity_ceiling`, `unconfirmed_observation`, `lever_blocked` and `paused`, and
  the manifest's `credence` declaration block.
- **v1 (2026-12-20).** Claims, grants, `resolve_context`, `check_items`,
  `authorize_purchase`, `get_public_profile`, signed hash-chained receipts.
