// pkgames core · hashing and hex helpers.
// Uses the platform's Web Crypto (browsers, and Node 20+ as globalThis.crypto).

export function toHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function fromHex(hex) {
  if (typeof hex !== "string" || !/^([0-9a-f]{2})*$/i.test(hex)) throw new Error("not a hex string");
  return Uint8Array.from(hex.match(/../g) || [], (b) => parseInt(b, 16));
}

export async function sha256(data) {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data;
  return new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
}

export async function sha256Hex(data) {
  return toHex(await sha256(data));
}

// Only for nonces and run ids. The browser's randomness never picks an outcome.
export function randomHex(nBytes) {
  return toHex(crypto.getRandomValues(new Uint8Array(nBytes)));
}

export const hasCrypto = () =>
  !!(globalThis.crypto && globalThis.crypto.subtle && globalThis.crypto.getRandomValues);
