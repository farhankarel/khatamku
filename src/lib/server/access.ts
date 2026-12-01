import { randomInt, randomUUID } from "node:crypto";
import { renderOtpEmail } from "@/emails/otp";
import { ID_EXAMPLE, isLegacyId, normalizeKhatamId } from "@/lib/khatam/id";
import { db } from "./db";
import { hmac, safeEqual, sha256 } from "./crypto";
import { getEmailProvider } from "./email";
import { ApiError } from "./journey";
import { hit, peek } from "./rate-limit";

export const OTP_TTL_MS = 10 * 60 * 1000;
export const OTP_MAX_ATTEMPTS = 5;
export const RESEND_COOLDOWN_SECONDS = 60;
const WINDOW = 15 * 60;

export const GENERIC_VERIFY_ERROR = "Kode tidak valid atau sudah kedaluwarsa. Periksa kembali atau minta kode baru.";

const codeMac = (challengeId: string, sessionDigest: string, code: string) => hmac(`otp:${challengeId}:${sessionDigest}:${code}`);

export const MAX_ID_MISSES = 8; // wrong-ID attempts per IP per 15 min

export type AccessRequestResult =
  | { status: "AUTHORIZED" }
  /** New-format ID matched: the caller must issue a tracker session for this journey. */
  | { status: "GRANTED"; journeyId: string }
  | { status: "EMAIL_REQUIRED" }
  | { status: "CHALLENGE"; challengeId: string; resendAfterSeconds: number; expiresInSeconds: number; deliver?: () => Promise<void> };

export interface AccessRequestArgs {
  khatamId: string;
  email?: string;
  sessionDigest: string;
  ipDigest: string;
  /** The ID the current browser session is already authorized for (if any). */
  authorizedKhatamId?: string | null;
}

/**
 * Starts passwordless access. The response is identical (shape and status) whether or not
 * the ID/email pair exists: mismatches get a decoy challenge and no email is sent.
 */
export async function requestAccess(a: AccessRequestArgs): Promise<AccessRequestResult> {
  const id = normalizeKhatamId(a.khatamId);
  if (!id) throw new ApiError(400, "BAD_ID", `Format Khatam ID tidak valid. Contoh: ${ID_EXAMPLE}.`);
  if (a.authorizedKhatamId && a.authorizedKhatamId === id) return { status: "AUTHORIZED" };

  // New-format IDs are 60-bit random values: possession is the credential, no email step.
  // Legacy 6-digit IDs are guessable, so they keep requiring a verified mailbox.
  if (!isLegacyId(id)) {
    const missKey = `idlogin:miss:${a.ipDigest}`;
    if ((await peek(missKey, WINDOW)) >= MAX_ID_MISSES) {
      throw new ApiError(429, "RATE_LIMITED", "Terlalu banyak percobaan. Coba lagi beberapa saat lagi.", { retryAfterSeconds: 900 });
    }
    const found = await db.khatamJourney.findUnique({ where: { khatamId: id }, select: { id: true } });
    if (!found) {
      await hit(missKey, WINDOW); // only wrong IDs consume the budget
      throw new ApiError(404, "NOT_FOUND", "Khatam ID tidak ditemukan. Periksa kembali penulisannya.");
    }
    return { status: "GRANTED", journeyId: found.id };
  }

  const email = (a.email ?? "").trim().toLowerCase();
  if (!email) return { status: "EMAIL_REQUIRED" };
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new ApiError(400, "BAD_EMAIL", "Format email tidak valid.");

  const [ip, byId, byEmail, day] = await Promise.all([
    hit(`otp:ip:${a.ipDigest}`, WINDOW),
    hit(`otp:id:${sha256(id)}`, WINDOW),
    hit(`otp:email:${hmac(`email:${email}`)}`, WINDOW),
    hit(`otp:day:${sha256(id)}`, 86_400),
  ]);
  if (ip > 5 || byId > 5 || byEmail > 5 || day > 20) {
    throw new ApiError(429, "RATE_LIMITED", "Terlalu banyak permintaan kode. Coba lagi beberapa saat lagi.", { retryAfterSeconds: 900 });
  }

  // Resend cooldown applies to every challenge (decoy or real) so it leaks nothing.
  const latest = await db.accessChallenge.findFirst({ where: { sessionDigest: a.sessionDigest }, orderBy: { createdAt: "desc" } });
  if (latest) {
    const wait = RESEND_COOLDOWN_SECONDS - (Date.now() - latest.createdAt.getTime()) / 1000;
    if (wait > 0 && !latest.consumedAt && latest.expiresAt > new Date()) {
      return { status: "CHALLENGE", challengeId: latest.id, resendAfterSeconds: Math.ceil(wait), expiresInSeconds: Math.max(0, Math.floor((latest.expiresAt.getTime() - Date.now()) / 1000)) };
    }
  }

  const journey = await db.khatamJourney.findUnique({ where: { khatamId: id }, select: { id: true, email: true, displayName: true } });
  const match = !!journey && safeEqual(journey.email.toLowerCase(), email);

  const challengeId = randomUUID();
  const code = match ? String(randomInt(0, 1_000_000)).padStart(6, "0") : null;
  await db.$transaction([
    db.accessChallenge.updateMany({ where: { sessionDigest: a.sessionDigest, consumedAt: null }, data: { consumedAt: new Date() } }),
    db.accessChallenge.create({
      data: {
        id: challengeId,
        journeyId: match ? journey!.id : null,
        sessionDigest: a.sessionDigest,
        codeHmac: code ? codeMac(challengeId, a.sessionDigest, code) : null,
        expiresAt: new Date(Date.now() + OTP_TTL_MS),
      },
    }),
  ]);

  const deliver =
    match && code
      ? async () => {
          try {
            const mail = renderOtpEmail({ code, displayName: journey!.displayName });
            await getEmailProvider().send({ to: journey!.email, subject: mail.subject, html: mail.html, text: mail.text, idempotencyKey: `otp-${challengeId}`, sensitive: true });
          } catch {
            /* delivery failure is intentionally indistinguishable to the caller */
          }
        }
      : undefined;

  return { status: "CHALLENGE", challengeId, resendAfterSeconds: RESEND_COOLDOWN_SECONDS, expiresInSeconds: OTP_TTL_MS / 1000, deliver };
}

export async function verifyAccess(args: { challengeId: string; code: string; sessionDigest: string; ipDigest: string }): Promise<{ journeyId: string }> {
  const fail = () => new ApiError(400, "INVALID_CODE", GENERIC_VERIFY_ERROR);
  if ((await hit(`otpv:ip:${args.ipDigest}`, WINDOW)) > 20) {
    throw new ApiError(429, "RATE_LIMITED", "Terlalu banyak percobaan. Coba lagi beberapa saat lagi.", { retryAfterSeconds: 900 });
  }
  if (!/^[0-9a-f-]{36}$/i.test(args.challengeId) || !/^\d{6}$/.test(args.code)) throw fail();

  const ch = await db.accessChallenge.findUnique({ where: { id: args.challengeId } });
  if (!ch || ch.consumedAt || ch.expiresAt < new Date() || !safeEqual(ch.sessionDigest, args.sessionDigest)) throw fail();

  // Atomically spend an attempt; stops brute force even under concurrency.
  const spent = await db.accessChallenge.updateMany({
    where: { id: ch.id, consumedAt: null, attemptCount: { lt: OTP_MAX_ATTEMPTS } },
    data: { attemptCount: { increment: 1 } },
  });
  if (spent.count === 0) throw fail();

  const ok = !!ch.codeHmac && !!ch.journeyId && safeEqual(ch.codeHmac, codeMac(ch.id, ch.sessionDigest, args.code));
  if (!ok) throw fail();

  const consumed = await db.accessChallenge.updateMany({ where: { id: ch.id, consumedAt: null }, data: { consumedAt: new Date() } });
  if (consumed.count === 0) throw fail(); // single use, even under a race
  return { journeyId: ch.journeyId! };
}
