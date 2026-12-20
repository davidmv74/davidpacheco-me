// Canonical JSON: object keys sorted, no whitespace. Used to hash receipts, so the same
// entry always hashes to the same bytes in every browser and in Node.

/**
 * Serialize a JSON value with sorted object keys.
 *
 * :param value: Any JSON-compatible value.
 * :return: The canonical JSON string.
 */
export function canonicalJson(value) {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(",")}]`;
  }
  const keys = Object.keys(value).filter(k => value[k] !== undefined).sort();
  return `{${keys.map(k => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(",")}}`;
}

/**
 * Deep-copy plain JSON data.
 *
 * :param value: JSON-compatible data.
 * :return: An independent copy.
 */
export function clone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}
