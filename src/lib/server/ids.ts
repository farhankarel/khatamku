import { randomInt } from "node:crypto";
import { KHATAM_ID_RE, LEGACY6_ID_RE, LEGACY12_ID_RE } from "@/lib/khatam/id";

export { KHATAM_ID_RE, LEGACY6_ID_RE, LEGACY12_ID_RE };

/**
 * New Khatam ID: `KH-` + 8 digits drawn uniformly from the CSPRNG (`crypto.randomInt` uses
 * rejection sampling, so there is no modulo bias). 10^8 values; the DB unique constraint plus the
 * bounded retry in createJourney handle collisions.
 */
export function generateKhatamId(int: (max: number) => number = (m) => randomInt(0, m)): string {
  return `KH-${String(int(100_000_000)).padStart(8, "0")}`;
}

/** Legacy 6-digit IDs (v1). Only used by tests to simulate pre-existing journeys. */
export function generateLegacyKhatamId(): string {
  const n = String(randomInt(0, 1_000_000)).padStart(6, "0");
  return `KH-${n.slice(0, 3)}-${n.slice(3)}`;
}
