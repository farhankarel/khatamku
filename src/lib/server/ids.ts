import { randomBytes, randomInt } from "node:crypto";
import { ID_ALPHABET, KHATAM_ID_RE, LEGACY_ID_RE } from "@/lib/khatam/id";

export { KHATAM_ID_RE, LEGACY_ID_RE };

/**
 * New Khatam ID: 12 characters x 5 bits = 60 bits of CSPRNG output (`KH-XXXX-XXXX-XXXX`).
 * `byte & 31` is unbiased because 256 is a multiple of 32.
 */
export function generateKhatamId(bytes: (n: number) => Uint8Array = randomBytes): string {
  const b = bytes(12);
  const chars = Array.from(b, (x) => ID_ALPHABET[x & 31]!).join("");
  return `KH-${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
}

/** Legacy 6-digit IDs (v1). Only used by tests to simulate pre-existing journeys. */
export function generateLegacyKhatamId(): string {
  const n = String(randomInt(0, 1_000_000)).padStart(6, "0");
  return `KH-${n.slice(0, 3)}-${n.slice(3)}`;
}
