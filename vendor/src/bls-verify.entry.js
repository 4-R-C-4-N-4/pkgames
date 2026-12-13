// Built from @noble/curves 2.5.0 (MIT, Paul Miller) with esbuild.
// Verifies a drand "bls-unchained-g1-rfc9380" beacon (quicknet):
// signature on G1, public key on G2, message = sha256(round as u64 big-endian).
import { bls12_381 } from '@noble/curves/bls12-381.js';
import { sha256 } from '@noble/hashes/sha2.js';
const DST = 'BLS_SIG_BLS12381G1_XMD:SHA-256_SSWU_RO_NUL_';
const fromHex = (h) => {
  if (typeof h !== 'string' || !/^([0-9a-f]{2})*$/i.test(h)) throw new Error('bad hex');
  return Uint8Array.from(h.match(/../g) || [], (b) => parseInt(b, 16));
};
export function verifyUnchainedG1(publicKeyHex, round, signatureHex) {
  try {
    const msg = new Uint8Array(8);
    new DataView(msg.buffer).setBigUint64(0, BigInt(round));
    const S = bls12_381.shortSignatures;
    return S.verify(fromHex(signatureHex), S.hash(sha256(msg), DST), fromHex(publicKeyHex));
  } catch (e) {
    return false;
  }
}
