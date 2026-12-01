/** Normalises lowercase/spaces/pasted digits into the canonical `KH-XXX-XXX`, or null when invalid. */
export function normalizeKhatamId(input: string): string | null {
  const compact = input.toUpperCase().replace(/[\s\-_.]/g, "");
  const m = /^(?:KH)?(\d{6})$/.exec(compact);
  return m ? `KH-${m[1]!.slice(0, 3)}-${m[1]!.slice(3)}` : null;
}
