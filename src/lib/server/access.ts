import { ID_EXAMPLE, normalizeKhatamId } from "@/lib/khatam/id";
import { db } from "./db";
import { ApiError } from "./journey";
import { hit, peek } from "./rate-limit";

/** Wrong-ID attempts allowed per IP. Valid logins never consume this budget. */
export const MAX_ID_MISSES = 8; // per 15 minutes
export const MAX_ID_MISSES_DAY = 40; // per 24 hours
const WINDOW = 15 * 60;

export type AccessResult =
  | { status: "AUTHORIZED" } // the browser session already covers this journey
  | { status: "GRANTED"; journeyId: string }; // ID matched: caller issues a tracker session

/**
 * Khatam-ID-only access. The ID is the credential, so brute force is the threat: wrong guesses are
 * counted per IP (short + daily windows) and the lock-out also applies to otherwise valid IDs.
 */
export async function loginWithId(a: { khatamId: string; ipDigest: string; authorizedKhatamId?: string | null }): Promise<AccessResult> {
  const id = normalizeKhatamId(a.khatamId);
  if (!id) throw new ApiError(400, "BAD_ID", `Format Khatam ID tidak valid. Contoh: ${ID_EXAMPLE}.`);
  if (a.authorizedKhatamId && a.authorizedKhatamId === id) return { status: "AUTHORIZED" };

  const shortKey = `idlogin:miss:${a.ipDigest}`;
  const dayKey = `idlogin:missday:${a.ipDigest}`;
  const [short, day] = await Promise.all([peek(shortKey, WINDOW), peek(dayKey, 86_400)]);
  if (short >= MAX_ID_MISSES || day >= MAX_ID_MISSES_DAY) {
    throw new ApiError(429, "RATE_LIMITED", "Terlalu banyak percobaan. Coba lagi beberapa saat lagi.", { retryAfterSeconds: 900 });
  }

  const found = await db.khatamJourney.findUnique({ where: { khatamId: id }, select: { id: true } });
  if (!found) {
    await Promise.all([hit(shortKey, WINDOW), hit(dayKey, 86_400)]);
    throw new ApiError(404, "NOT_FOUND", "Khatam ID tidak ditemukan. Periksa kembali penulisannya.");
  }
  return { status: "GRANTED", journeyId: found.id };
}
