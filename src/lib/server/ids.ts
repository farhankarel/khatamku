import { randomInt } from "node:crypto";

export const KHATAM_ID_RE = /^KH-[0-9]{3}-[0-9]{3}$/;

/** Public reference only — 1M namespace, guessable. Never an access credential. */
export function generateKhatamId(rand: (max: number) => number = (m) => randomInt(0, m)): string {
  const n = String(rand(1_000_000)).padStart(6, "0");
  return `KH-${n.slice(0, 3)}-${n.slice(3)}`;
}
