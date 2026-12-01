/**
 * Khatam ID formats. Any valid ID opens the tracker directly (no email/OTP), so the ID is a bearer
 * credential: keep it private. Guessing is limited by per-IP rate limits (see server/access.ts).
 *
 *  - CURRENT : `KH-12345678` — 8 random digits from a CSPRNG (~26.6 bits).
 *  - LEGACY 6: `KH-123-456`  — v1 IDs (~20 bits), kept as-is (never regenerated).
 *  - LEGACY 12: `KH-XXXX-XXXX-XXXX` — short-lived v3 format (60 bits), kept as-is.
 */
export const ID_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"; // Crockford (v3 legacy IDs)
export const KHATAM_ID_RE = /^KH-[0-9]{8}$/;
export const LEGACY6_ID_RE = /^KH-[0-9]{3}-[0-9]{3}$/;
export const LEGACY12_ID_RE = /^KH-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/;
export const ID_EXAMPLE = "KH-48291736";

export const isValidKhatamId = (id: string) => KHATAM_ID_RE.test(id) || LEGACY6_ID_RE.test(id) || LEGACY12_ID_RE.test(id);

/** Loose input (case, spaces, dashes, pasted compact forms) → canonical ID, or null. */
export function normalizeKhatamId(input: string): string | null {
  const compact = input.toUpperCase().replace(/[\s\-_.]/g, "");
  let body = compact;
  if ((compact.length === 10 || compact.length === 8 || compact.length === 14) && compact.startsWith("KH")) {
    // "KH" + 8 digits | "KH" + 6 digits | "KH" + 12 chars. An 8-char body that starts with "KH" can only be a
    // v3-style 12-char ID if it is longer, so length disambiguates.
    const rest = compact.slice(2);
    if (/^\d{8}$/.test(rest) || /^\d{6}$/.test(rest) || rest.length === 12) body = rest;
  }
  if (/^\d{8}$/.test(body)) return `KH-${body}`;
  if (/^\d{6}$/.test(body)) return `KH-${body.slice(0, 3)}-${body.slice(3)}`;
  const m = body.replace(/O/g, "0").replace(/[IL]/g, "1");
  if (/^[0-9A-HJKMNP-TV-Z]{12}$/.test(m)) return `KH-${m.slice(0, 4)}-${m.slice(4, 8)}-${m.slice(8)}`;
  return null;
}
