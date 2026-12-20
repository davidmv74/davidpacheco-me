// The receipt log: append-only, hash-chained and signed.
//
// Each entry is {seq, ts, actor_origin, action, claims_disclosed, purpose, decision,
// retention_term, details, prev_hash, hash, signature}. claims_disclosed holds each
// disclosed claim's provenance envelope, exactly as it left. hash = SHA-256 over the canonical entry (without
// hash and signature) followed by prev_hash. signature = ECDSA P-256 over the hash, with
// a keypair generated in this browser.
//
// What this proves: the log has not been edited or reordered since it was written, and
// entries were written by the holder of this browser's key. The whole chain verifies from
// an export alone (see tools/verify_export.mjs), without trusting the Credence site or any
// server; pin the key fingerprint you wrote down to rule out a swapped key. What it does
// NOT do: hide
// anything, or stop a party from inferring things from what it was told. It is an audit
// trail, not encryption.
import { canonicalJson, clone } from "./canonical.js";

const GENESIS = "0".repeat(64);
const ALGO = { name: "ECDSA", namedCurve: "P-256" };
const SIGN = { name: "ECDSA", hash: "SHA-256" };

/**
 * Hex-encode bytes.
 *
 * :param buffer: An ArrayBuffer.
 * :return: Lowercase hex.
 */
function hex(buffer) {
  return [...new Uint8Array(buffer)].map(b => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Decode hex into bytes.
 *
 * :param text: Hex text.
 * :return: A Uint8Array.
 */
function unhex(text) {
  const out = new Uint8Array(text.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(text.slice(i * 2, i * 2 + 2), 16);
  return out;
}

/**
 * SHA-256 of a string, as hex.
 *
 * :param text: The text.
 * :return: A promise of the hex digest.
 */
export async function sha256Hex(text) {
  return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
}

/**
 * The part of an entry that is hashed: everything except hash and signature.
 *
 * :param entry: A receipt entry.
 * :return: The hashed body.
 */
function body(entry) {
  const { hash, signature, ...rest } = entry;
  return rest;
}

/**
 * Make a new signing keypair, exportable so it can live in browser storage.
 *
 * :return: A promise of {privateJwk, publicJwk}.
 */
export async function generateSigningKey() {
  const pair = await crypto.subtle.generateKey(ALGO, true, ["sign", "verify"]);
  return {
    privateJwk: await crypto.subtle.exportKey("jwk", pair.privateKey),
    publicJwk: await crypto.subtle.exportKey("jwk", pair.publicKey),
  };
}

/**
 * A short fingerprint of a public key, for display.
 *
 * :param publicJwk: The public key.
 * :return: A promise of 16 hex characters.
 */
export async function keyFingerprint(publicJwk) {
  return (await sha256Hex(canonicalJson({ crv: publicJwk.crv, kty: publicJwk.kty, x: publicJwk.x, y: publicJwk.y }))).slice(0, 16);
}

/**
 * Append one entry to a log, chaining and signing it.
 *
 * :param log: The existing entries (not changed).
 * :param fields: actor_origin, action, purpose, decision, claims_disclosed, retention_term,
 *   details.
 * :param key: {privateJwk} for signing.
 * :param now: The time to stamp, as a Date.
 * :return: A promise of the new entry.
 */
export async function makeEntry(log, fields, key, now = new Date()) {
  const prev = log.length ? log[log.length - 1] : null;
  const entry = {
    seq: prev ? prev.seq + 1 : 1,
    ts: now.toISOString(),
    actor_origin: fields.actor_origin || "self",
    action: fields.action,
    claims_disclosed: clone(fields.claims_disclosed || []),
    purpose: fields.purpose || "",
    decision: fields.decision || "",
    retention_term: fields.retention_term || null,
    details: clone(fields.details || {}),
    prev_hash: prev ? prev.hash : GENESIS,
  };
  entry.hash = await sha256Hex(canonicalJson(entry) + entry.prev_hash);
  const privateKey = await crypto.subtle.importKey("jwk", key.privateJwk, ALGO, false, ["sign"]);
  entry.signature = hex(await crypto.subtle.sign(SIGN, privateKey, unhex(entry.hash)));
  return entry;
}

/**
 * Verify a whole log: sequence, chain links, hashes and signatures.
 *
 * :param log: The entries.
 * :param publicJwk: The key that signed them.
 * :return: A promise of {ok, checked, failures: [{seq, problem}]}.
 */
export async function verifyLog(log, publicJwk) {
  const failures = [];
  let publicKey = null;
  try {
    publicKey = await crypto.subtle.importKey("jwk", publicJwk, ALGO, false, ["verify"]);
  } catch {
    return { ok: false, checked: 0, failures: [{ seq: 0, problem: "The signing key cannot be read." }] };
  }
  let prevHash = GENESIS;
  for (let i = 0; i < log.length; i++) {
    const entry = log[i];
    if (entry.seq !== i + 1) failures.push({ seq: entry.seq, problem: `Expected entry ${i + 1} here: an entry was removed or reordered.` });
    if (entry.prev_hash !== prevHash) failures.push({ seq: entry.seq, problem: "Its link to the previous entry is broken." });
    const expected = await sha256Hex(canonicalJson(body(entry)) + entry.prev_hash);
    if (expected !== entry.hash) failures.push({ seq: entry.seq, problem: "Its contents changed after it was written (hash mismatch)." });
    let signed = false;
    try {
      signed = /^[0-9a-f]+$/.test(entry.signature || "") && await crypto.subtle.verify(SIGN, publicKey, unhex(entry.signature), unhex(entry.hash));
    } catch {
      signed = false;
    }
    if (!signed) failures.push({ seq: entry.seq, problem: "Its signature does not match this Credence's key." });
    prevHash = entry.hash;
  }
  return { ok: failures.length === 0, checked: log.length, failures };
}
