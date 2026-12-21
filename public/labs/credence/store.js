// Opens the user's Credence in this window.
//
// Credence keeps its state in this origin's localStorage, encrypted (see core/vault.js). Only a top-level Credence window
// (this site's page, or the Credence window another site opens) uses it. A hidden frame
// inside another site gets the browser's partitioned storage for that site, which is a
// different, empty store, so frames never read or write claims: they only serve the
// public profile.
import { Credence } from "./core/credence.js";
import { encryptedStorage } from "./core/vault.js";

const BASE = new URL("./", import.meta.url);

/**
 * Read a JSON file next to this module.
 *
 * :param path: The relative path.
 * :return: A promise of the parsed JSON.
 */
export async function readJson(path) {
  const response = await fetch(new URL(path, BASE), { cache: "no-store" });
  if (!response.ok) throw new Error(`${path} answered ${response.status}`);
  return response.json();
}

/**
 * Whether this window may hold the user's state: a top-level window on this origin.
 *
 * :return: True for a top-level window.
 */
export function isTopLevel() {
  return typeof window !== "undefined" && window.top === window;
}

let opening = null;

/**
 * Open Credence over this origin's localStorage. Refuses in a frame.
 *
 * :return: A promise of the Credence instance.
 * :raises Error: In a frame, where the user's store is not reachable.
 */
export function openCredence() {
  if (!isTopLevel()) {
    return Promise.reject(new Error("Credence keeps your claims only in its own window, not in a frame inside another site."));
  }
  if (!opening) {
    opening = (async () => {
      const [config, seed] = await Promise.all([readJson("config.json"), readJson("seeds/claims.json")]);
      return new Credence(encryptedStorage(window.localStorage), { config, seed, startEmpty: true });
    })();
  }
  return opening;
}

/**
 * The deployment config (merchant origins and labels), readable from any window.
 *
 * :return: A promise of the config.
 */
export function readConfig() {
  return readJson("config.json");
}
