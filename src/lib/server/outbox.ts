import { formatPosition } from "@/lib/quran/position";
import { renderKhatamEmail } from "@/emails/khatam-id";
import { db } from "./db";
import { env } from "./env";
import { getEmailProvider } from "./email";
import { hit } from "./rate-limit";

export const AUTO_RETRY_DELAYS_MIN = [1, 5, 15];
export const MAX_AUTO_ATTEMPTS = 3;
export const LEASE_SECONDS = 60;
export const MANUAL_RETRY_COOLDOWN_SECONDS = 60;
export const MAX_MANUAL_RETRIES_PER_DAY = 3;
export const DEV_NOT_SENT = "DEV_NOT_SENT";

/**
 * Atomically claims an outbox row and attempts one send.
 * Safe to call concurrently: only one caller wins the claim.
 */
export async function attemptSend(outboxId: string, opts: { manual?: boolean } = {}): Promise<void> {
  const now = new Date();
  const claimed = await db.emailOutbox.updateMany({
    where: {
      id: outboxId,
      OR: [
        { status: "PENDING", nextAttemptAt: { lte: now } },
        { status: "SENDING", leaseUntil: { lt: now } },
      ],
    },
    data: {
      status: "SENDING",
      leaseUntil: new Date(now.getTime() + LEASE_SECONDS * 1000),
      attemptCount: { increment: 1 },
      lastAttemptAt: now,
    },
  });
  if (claimed.count === 0) return;

  const row = await db.emailOutbox.findUniqueOrThrow({ where: { id: outboxId }, include: { journey: true } });
  const j = row.journey;
  const mail = renderKhatamEmail({
    displayName: j.displayName,
    khatamId: j.khatamId,
    plan: {
      startDate: j.startDate.toISOString().slice(0, 10),
      targetDate: j.targetDate.toISOString().slice(0, 10),
      versesPerDay: j.versesPerDay,
      durationDays: j.durationDays,
    },
    homeUrl: env.appUrl,
    baselineLabel: j.baselineSurah && j.baselineAyah ? formatPosition({ surahNumber: j.baselineSurah, ayahNumber: j.baselineAyah }) : null,
    initialRemaining: j.totalVerses - j.baselineVersesRead,
  });

  let result;
  try {
    result = await getEmailProvider().send({
      to: j.email,
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
      idempotencyKey: `khatam-id-${row.id}`,
    });
  } catch {
    result = { ok: false as const, code: "ADAPTER_ERROR", permanent: false };
  }

  if (result.ok) {
    if (!result.sent) {
      // Development adapter: nothing left the machine. Stay honest: not accepted by any provider.
      await db.emailOutbox.update({
        where: { id: row.id },
        data: { status: "PENDING", nextAttemptAt: null, leaseUntil: null, lastErrorCode: DEV_NOT_SENT },
      });
      return;
    }
    await db.emailOutbox.update({
      where: { id: row.id },
      data: {
        status: "ACCEPTED",
        providerMessageId: result.messageId,
        acceptedAt: new Date(),
        leaseUntil: null,
        nextAttemptAt: null,
        lastErrorCode: null,
      },
    });
    return;
  }

  if (result.recipientRejected) {
    await db.emailOutbox.update({
      where: { id: row.id },
      data: { status: "BOUNCED", lastErrorCode: result.code, leaseUntil: null, nextAttemptAt: null },
    });
    return;
  }

  const attempts = row.attemptCount; // value after increment
  const canAuto = !opts.manual && !result.permanent && attempts < MAX_AUTO_ATTEMPTS;
  if (canAuto) {
    const delayMin = AUTO_RETRY_DELAYS_MIN[Math.min(attempts - 1, AUTO_RETRY_DELAYS_MIN.length - 1)] ?? 15;
    await db.emailOutbox.update({
      where: { id: row.id },
      data: {
        status: "PENDING",
        lastErrorCode: result.code,
        leaseUntil: null,
        nextAttemptAt: new Date(Date.now() + delayMin * 60_000),
      },
    });
  } else {
    await db.emailOutbox.update({
      where: { id: row.id },
      data: { status: "FAILED", lastErrorCode: result.code, leaseUntil: null, nextAttemptAt: null },
    });
  }
}

export type RetryOutcome =
  | { ok: true }
  | { ok: false; reason: "NOT_ELIGIBLE" | "COOLDOWN" | "LIMIT"; retryAfterSeconds?: number };

/** Manual retry for the SAME journey's outbox row. Never creates a journey or a second row. */
export async function manualRetry(journeyId: string): Promise<RetryOutcome> {
  const row = await db.emailOutbox.findUnique({ where: { journeyId_templateType: { journeyId, templateType: "KHATAM_ID" } } });
  if (!row || row.status !== "FAILED") return { ok: false, reason: "NOT_ELIGIBLE" };

  if (row.lastAttemptAt) {
    const wait = MANUAL_RETRY_COOLDOWN_SECONDS - (Date.now() - row.lastAttemptAt.getTime()) / 1000;
    if (wait > 0) return { ok: false, reason: "COOLDOWN", retryAfterSeconds: Math.ceil(wait) };
  }
  const count = await hit(`retry:${journeyId}`, 86_400);
  if (count > MAX_MANUAL_RETRIES_PER_DAY) return { ok: false, reason: "LIMIT", retryAfterSeconds: 3600 };

  const moved = await db.emailOutbox.updateMany({
    where: { id: row.id, status: "FAILED" },
    data: { status: "PENDING", nextAttemptAt: new Date() },
  });
  if (moved.count === 0) return { ok: false, reason: "NOT_ELIGIBLE" };
  await attemptSend(row.id, { manual: true });
  return { ok: true };
}

/** Scheduled worker: processes due rows with bounded concurrency. */
export async function processDue(limit = 20, concurrency = 5): Promise<number> {
  const now = new Date();
  const due = await db.emailOutbox.findMany({
    where: {
      OR: [
        { status: "PENDING", nextAttemptAt: { lte: now } },
        { status: "SENDING", leaseUntil: { lt: now } },
      ],
    },
    orderBy: { nextAttemptAt: "asc" },
    take: limit,
    select: { id: true },
  });
  let i = 0;
  const workers = Array.from({ length: Math.min(concurrency, due.length) }, async () => {
    while (i < due.length) {
      const item = due[i++];
      if (item) await attemptSend(item.id);
    }
  });
  await Promise.all(workers);
  return due.length;
}

