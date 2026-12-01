import { Prisma, type EmailOutbox, type KhatamJourney } from "@prisma/client";
import { calculateDailyPlan, calculateDatePlan } from "@/lib/khatam/calculations";
import { TOTAL_VERSES } from "@/lib/khatam/constants";
import { todayInJakarta, calendarDayDifference } from "@/lib/khatam/dates";
import type { JourneySummary, PlanResult, ReceiptSummary } from "@/lib/khatam/types";
import {
  baselineOf,
  BEGINNING,
  resolveDisplayName,
  validateDateRange,
  DATE_RANGE_MESSAGES,
  type CreateJourneyInput,
} from "@/lib/khatam/validation";
import { METADATA_VERSION } from "@/lib/quran/metadata";
import { fromGlobalIndex } from "@/lib/quran/position";
import { canonicalJson, hmac, sha256 } from "./crypto";
import { db } from "./db";
import { generateKhatamId } from "./ids";
import { getEmailProvider } from "./email";
import { DEV_NOT_SENT, MANUAL_RETRY_COOLDOWN_SECONDS } from "./outbox";
import { hit } from "./rate-limit";

export const RECEIPT_TTL_MS = 24 * 60 * 60 * 1000;
export const MAX_ID_ATTEMPTS = 6;

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public extra: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

/** Server-side recomputation: never trusts client totals. */
export function computePlan(input: CreateJourneyInput, today = todayInJakarta()): PlanResult {
  const baseline = baselineOf(input.startPosition ?? BEGINNING);
  if (baseline >= TOTAL_VERSES) {
    throw new ApiError(400, "VALIDATION", "Bacaan ini sudah selesai. Untuk perjalanan baru, pilih mulai dari awal atau ubah posisi terakhir.", { fields: { startPosition: "Bacaan ini sudah selesai." } });
  }
  if (input.mode === "DATE") {
    const err = validateDateRange(input.startDate, input.targetDate, today);
    if (err) throw new ApiError(400, "VALIDATION", DATE_RANGE_MESSAGES[err], { fields: { [err.startsWith("START") ? "startDate" : "targetDate"]: DATE_RANGE_MESSAGES[err] } });
    return calculateDatePlan(input.startDate, input.targetDate, baseline);
  }
  return calculateDailyPlan(today, input.versesPerDay, baseline);
}

function d(iso: string) {
  return new Date(`${iso}T00:00:00.000Z`);
}
const iso = (date: Date) => date.toISOString().slice(0, 10);

type Full = KhatamJourney & { outbox: EmailOutbox[] };

export function planFromJourney(j: KhatamJourney): PlanResult {
  const start = iso(j.startDate);
  const target = iso(j.targetDate);
  // The ORIGINAL plan (immutable): computed from the setup baseline, never from current progress.
  return j.mode === "DATE"
    ? calculateDatePlan(start, target, j.baselineVersesRead)
    : calculateDailyPlan(start, j.versesPerDay, j.baselineVersesRead);
}

export function summarize(j: Full): JourneySummary {
  const ob = j.outbox[0];
  return {
    khatamId: j.khatamId,
    displayName: j.displayName,
    plan: planFromJourney(j),
    baselinePosition: j.baselineSurah && j.baselineAyah ? { surahNumber: j.baselineSurah, ayahNumber: j.baselineAyah } : null,
    emailStatus: ob?.status ?? "PENDING",
    emailNotSent: ob?.lastErrorCode === DEV_NOT_SENT || !getEmailProvider().delivers,
  };
}

export function summarizeReceipt(j: Full): ReceiptSummary {
  const ob = j.outbox[0];
  let retryAfter = 0;
  if (ob?.lastAttemptAt) {
    retryAfter = Math.max(0, Math.ceil(MANUAL_RETRY_COOLDOWN_SECONDS - (Date.now() - ob.lastAttemptAt.getTime()) / 1000));
  }
  return {
    ...summarize(j),
    email: j.email,
    canRetry: ob?.status === "FAILED",
    retryAfterSeconds: retryAfter,
  };
}

export interface CreateArgs {
  sessionDigest: string;
  idempotencyKey: string;
  input: CreateJourneyInput;
  ipDigest: string;
  now?: Date;
}

export async function findReceiptJourney(sessionDigest: string): Promise<Full | null> {
  const receipt = await db.creationReceipt.findFirst({
    where: { sessionDigest, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
    include: { journey: { include: { outbox: true } } },
  });
  return receipt?.journey ?? null;
}

async function replay(client: Prisma.TransactionClient | typeof db, keyDigest: string, sessionDigest: string, payloadDigest: string): Promise<Full | null> {
  const r = await client.creationReceipt.findUnique({
    where: { keyDigest },
    include: { journey: { include: { outbox: true } } },
  });
  if (!r) return null;
  // Same key from another browser session or with another payload => conflict (no info leak).
  if (r.sessionDigest !== sessionDigest || r.payloadDigest !== payloadDigest) {
    throw new ApiError(409, "IDEMPOTENCY_CONFLICT", "Permintaan ini tidak cocok dengan permintaan sebelumnya. Muat ulang dan coba lagi.");
  }
  if (r.expiresAt < new Date()) {
    throw new ApiError(409, "RECEIPT_EXPIRED", "Sesi pembuatan sudah kedaluwarsa. Mulai ulang dari awal.");
  }
  return r.journey;
}

export async function createJourney(rawArgs: CreateArgs): Promise<{ journey: Full; created: boolean }> {
  // Legacy payloads omit startPosition: normalise so the idempotency digest is stable.
  const args = { ...rawArgs, input: { ...rawArgs.input, startPosition: rawArgs.input.startPosition ?? BEGINNING } };
  const keyDigest = sha256(`idem:${args.idempotencyKey}`);
  const payloadDigest = sha256(canonicalJson(args.input));
  const email = args.input.email.trim().toLowerCase();
  const { displayName, isAnonymous } = resolveDisplayName(args.input);
  const ipKey = `create:ip:${args.ipDigest}`;
  const emailKey = `create:email:${hmac(`email:${email}`)}`;

  for (let attempt = 0; attempt < MAX_ID_ATTEMPTS; attempt++) {
    try {
      return await db.$transaction(async (tx) => {
        // Serialise requests sharing an idempotency key: duplicates become replays and
        // never spend rate-limit budget. Released automatically at commit/rollback.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${keyDigest}, 0))`;

        const replayed = await replay(tx, keyDigest, args.sessionDigest, payloadDigest);
        if (replayed) return { journey: replayed, created: false };

        const plan = computePlan(args.input);
        const [ipCount, emailCount] = await Promise.all([hit(ipKey, 3600, tx), hit(emailKey, 3600, tx)]);
        if (ipCount > 5 || emailCount > 3) {
          throw new ApiError(429, "RATE_LIMITED", "Terlalu banyak permintaan. Coba lagi dalam beberapa saat.", { retryAfterSeconds: 3600 });
        }
        const status = calendarDayDifference(plan.startDate, todayInJakarta()) > 0 ? "PLANNED" : "ACTIVE";

        const j = await tx.khatamJourney.create({
          data: {
            khatamId: generateKhatamId(),
            mode: plan.mode,
            displayName,
            isAnonymous,
            email,
            startDate: d(plan.startDate),
            targetDate: d(plan.targetDate),
            totalVerses: TOTAL_VERSES,
            versesPerDay: plan.versesPerDay,
            durationDays: plan.durationDays,
            baselineVersesRead: plan.baselineVersesRead,
            baselineSurah: args.input.startPosition.type === "RESUME" ? args.input.startPosition.surahNumber : null,
            baselineAyah: args.input.startPosition.type === "RESUME" ? args.input.startPosition.ayahNumber : null,
            versesRead: plan.baselineVersesRead,
            lastReadSurah: fromGlobalIndex(plan.baselineVersesRead)?.surahNumber ?? null,
            lastReadAyah: fromGlobalIndex(plan.baselineVersesRead)?.ayahNumber ?? null,
            metadataVersion: METADATA_VERSION,
            status,
          },
        });
        await tx.creationReceipt.create({
          data: {
            keyDigest,
            payloadDigest,
            sessionDigest: args.sessionDigest,
            journeyId: j.id,
            expiresAt: new Date(Date.now() + RECEIPT_TTL_MS),
          },
        });
        await tx.emailOutbox.create({ data: { journeyId: j.id, templateType: "KHATAM_ID" } });
        const journey = await tx.khatamJourney.findUniqueOrThrow({ where: { id: j.id }, include: { outbox: true } });
        return { journey, created: true };
      });
    } catch (e) {
      // khatamId collision => the whole transaction rolled back; retry with a fresh ID.
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") continue;
      throw e;
    }
  }
  throw new ApiError(503, "ID_EXHAUSTED", "Layanan sedang sibuk. Silakan coba lagi sebentar lagi.");
}
