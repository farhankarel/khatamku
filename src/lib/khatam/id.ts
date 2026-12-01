/**
 * Khatam ID formats.
 *  - NEW (v3): `KH-XXXX-XXXX-XXXX` — 12 Crockford-base32 characters = 60 bits from a CSPRNG.
 *    Unguessable, so possession of the ID is enough to open the tracker (it behaves like a secret).
 *  - LEGACY: `KH-123-456` — 6 digits (~20 bits). Existing IDs are never regenerated, but they are
 *    too guessable to authorize anything alone, so they still require email verification.
 */
export const ID_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"; // Crockford: no I, L, O, U
export const KHATAM_ID_RE = /^KH-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/;
export const LEGACY_ID_RE = /^KH-[0-9]{3}-[0-9]{3}$/;
export const ID_EXAMPLE = "KH-7QX4-M2PD-9TRB";

export const isLegacyId = (id: string) => LEGACY_ID_RE.test(id);
export const isValidKhatamId = (id: string) => KHATAM_ID_RE.test(id) || LEGACY_ID_RE.test(id);

/**
 * Normalises lowercase, spaces/dashes and pasted compact forms into the canonical ID, or null.
 * Crockford forgiveness: O→0 and I/L→1 so common typos still resolve.
 */
export function normalizeKhatamId(input: string): string | null {
  const compact = input.toUpperCase().replace(/[\s\-_.]/g, "");
  let body = compact;
  if ((compact.length === 14 || compact.length === 8) && compact.startsWith("KH")) body = compact.slice(2);
  if (/^\d{6}$/.test(body)) return `KH-${body.slice(0, 3)}-${body.slice(3)}`;
  const m = body.replace(/O/g, "0").replace(/[IL]/g, "1");
  if (/^[0-9A-HJKMNP-TV-Z]{12}$/.test(m)) return `KH-${m.slice(0, 4)}-${m.slice(4, 8)}-${m.slice(8)}`;
  return null;
}
