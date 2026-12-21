// Encrypted storage for Credence's state.
//
// Everything Credence keeps (facts, permissions, receipts and the receipt-signing key) is
// written to localStorage only as AES-GCM ciphertext. The 256-bit key is created in the
// browser with extractable: false and kept in IndexedDB as a CryptoKey object, so no
// script, extension sync, backup or copied profile file ever sees the raw key bytes: it
// can be used only by pages of this origin, in this browser, through WebCrypto.
//
// What this protects: storage dumps, synced or backed-up localStorage, a copied browser
// profile, and anything that reads localStorage without running inside this origin. What
// it cannot protect: a script that runs inside this origin (that is what the page's
// Content-Security-Policy is for), or someone using this browser profile.

const DB = "credence-vault";
const STORE = "keys";
const KEY_ID = "state-key-v1";
const PREFIX = "enc:v1:";

/**
 * Open the key database.
 *
 * :return: A promise of the IDBDatabase.
 */
function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/**
 * Run one request against the key store.
 *
 * :param mode: "readonly" or "readwrite".
 * :param fn: (store) => IDBRequest.
 * :return: A promise of the request's result.
 */
async function withStore(mode, fn) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

let keyPromise = null;

/**
 * This browser's state key: read from IndexedDB, or created (non-extractable) on first use.
 *
 * :return: A promise of the CryptoKey.
 */
export function stateKey() {
  keyPromise ||= (async () => {
    const existing = await withStore("readonly", s => s.get(KEY_ID));
    if (existing) return existing;
    const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    await withStore("readwrite", s => s.put(key, KEY_ID));
    // Another tab may have stored its key first; use whichever one won.
    return (await withStore("readonly", s => s.get(KEY_ID))) || key;
  })();
  return keyPromise;
}

const b64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const unb64 = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));

/**
 * Encrypt text for storage.
 *
 * :param text: The plaintext.
 * :param name: The storage key, bound in as additional data so ciphertext can't be moved.
 * :return: A promise of "enc:v1:<iv>:<ciphertext>".
 */
export async function seal(text, name) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: new TextEncoder().encode(name) }, await stateKey(), new TextEncoder().encode(text));
  return `${PREFIX}${b64(iv)}:${b64(data)}`;
}

/**
 * Decrypt stored text. Plain JSON from before encryption is accepted once, so an existing
 * store upgrades on its next write.
 *
 * :param stored: What localStorage holds.
 * :param name: The storage key.
 * :return: A promise of the plaintext, or null when absent.
 * :raises Error: When the ciphertext was changed or the key is not this browser's.
 */
export async function open(stored, name) {
  if (stored == null) return null;
  if (!stored.startsWith(PREFIX)) return stored;
  const [iv, data] = stored.slice(PREFIX.length).split(":");
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv), additionalData: new TextEncoder().encode(name) }, await stateKey(), unb64(data));
  return new TextDecoder().decode(plain);
}

/**
 * A Storage-like object over localStorage that encrypts every value. getItem and setItem
 * return promises; Credence awaits them.
 *
 * :param backing: The real Storage (window.localStorage).
 * :return: The encrypted store.
 */
export function encryptedStorage(backing) {
  return {
    encrypted: true,
    async getItem(name) {
      const stored = backing.getItem(name);
      // A store saved before encryption is sealed in place the first time it is read.
      if (stored != null && !stored.startsWith(PREFIX)) backing.setItem(name, await seal(stored, name));
      return open(stored, name);
    },
    async setItem(name, value) { backing.setItem(name, await seal(value, name)); },
    removeItem(name) { backing.removeItem(name); },
  };
}
