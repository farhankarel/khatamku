import { Prisma, type KhatamJourney, type ReadingLog } from "@prisma/client";
import { calendarDayDifference, todayInJakarta } from "@/lib/khatam/dates";
import { computeSnapshot, LARGE_JUMP_THRESHOLD, type TrackerSnapshot } from "@/lib/khatam/tracker";
import { TOTAL_VERSES } from "@/lib/khatam/constants";
import { fromGlobalIndex, globalIndex, isValidPosition, nextUnread, type Position } from "@/lib/quran/position";
import { canonicalJson, sha256 } from "./crypto";
import { db } from "./db";
import { ApiError } from "./journey";
import { hit } from "./rate-limit";

const iso = (d: Date) => d.toISOString().slice(0, 10);

export interface ProgressDTO {
  khatamId: string;
  displayName: string;
  mode: "DATE" | "DAILY";
  startDate: string;
  /** DATE: fixed deadline. DAILY: original estimate. Immutable. */
  targetDate: string;
  plannedDailyTarget: number;
  plannedDurationDays: number;
  baseline: { versesRead: number; position: Position | null };
  current: { versesRead: number; last: Position | null; next: Position | null };
  completedAt: string | null;
  version: number;
  today: string;
  snapshot: TrackerSnapshot;
}

export interface LogDTO {
  id: string;
  recordedAt: string;
  readingDate: string;
  previous: Position | null;
  current: Position;
  deltaVerses: number;
  source: "MANUAL" | "VOICE";
}

export const toPos = (n: number): Position | null => fromGlobalIndex(n);

export function logToDTO(l: ReadingLog): LogDTO {
  return {
    id: l.id,
    recordedAt: l.recordedAt.toISOString(),
    readingDate: iso(l.readingDate),
    previous: toPos(l.previousGlobalIndex),
    current: { surahNumber: l.surahNumber, ayahNumber: l.ayahNumber },
    deltaVerses: l.deltaVerses,
    source: l.source,
  };
}

async function todayReadOf(client: Prisma.TransactionClient | typeof db, journeyId: string, today: string): Promise<number> {
  const agg = await client.readingLog.aggregate({ where: { journeyId, readingDate: new Date(`${today}T00:00:00.000Z`) }, _sum: { deltaVerses: true } });
  return agg._sum.deltaVerses ?? 0;
}

export async function buildProgress(j: KhatamJourney, client: Prisma.TransactionClient | typeof db = db): Promise<ProgressDTO> {
  const today = todayInJakarta();
  const todayRead = await todayReadOf(client, j.id, today);
  const startDate = iso(j.startDate);
  const targetDate = iso(j.targetDate);
  const snapshot = computeSnapshot({
    mode: j.mode,
    startDate,
    targetDate,
    plannedDailyTarget: j.versesPerDay,
    plannedDurationDays: j.durationDays,
    baselineVersesRead: j.baselineVersesRead,
    versesRead: j.versesRead,
    todayRead,
    today,
  });
  return {
    khatamId: j.khatamId,
    displayName: j.displayName,
    mode: j.mode,
    startDate,
    targetDate,
    plannedDailyTarget: j.versesPerDay,
    plannedDurationDays: j.durationDays,
    baseline: { versesRead: j.baselineVersesRead, position: toPos(j.baselineVersesRead) },
    current: { versesRead: j.versesRead, last: toPos(j.versesRead), next: nextUnread(j.versesRead) },
    completedAt: j.completedAt?.toISOString() ?? null,
    version: j.version,
    today,
    snapshot,
  };
}

export async function getProgress(journeyId: string): Promise<ProgressDTO> {
  const j = await db.khatamJourney.findUniqueOrThrow({ where: { id: journeyId } });
  return buildProgress(j);
}

// ---- history -------------------------------------------------------------

const encodeCursor = (l: { recordedAt: Date; id: string }) => Buffer.from(`${l.recordedAt.toISOString()}|${l.id}`).toString("base64url");
function decodeCursor(c: string): { recordedAt: Date; id: string } | null {
  try {
    const [t, id] = Buffer.from(c, "base64url").toString().split("|");
    const d = new Date(t ?? "");
    return id && /^[0-9a-f-]{36}$/i.test(id) && !Number.isNaN(d.getTime()) ? { recordedAt: d, id } : null;
  } catch {
    return null;
  }
}

export async function listLogs(journeyId: string, cursor: string | null, limit = 10): Promise<{ items: LogDTO[]; nextCursor: string | null }> {
  const cur = cursor ? decodeCursor(cursor) : null;
  if (cursor && !cur) throw new ApiError(400, "BAD_CURSOR", "Permintaan tidak valid.");
  const rows = await db.readingLog.findMany({
    where: {
      journeyId, // every query is scoped to the authorized journey
      ...(cur ? { OR: [{ recordedAt: { lt: cur.recordedAt } }, { recordedAt: cur.recordedAt, id: { lt: cur.id } }] } : {}),
    },
    orderBy: [{ recordedAt: "desc" }, { id: "desc" }],
    take: limit + 1,
  });
  const page = rows.slice(0, limit);
  return { items: page.map(logToDTO), nextCursor: rows.length > limit ? encodeCursor(page[page.length - 1]!) : null };
}

// ---- logging -------------------------------------------------------------

export interface LogInput {
  surahNumber: number;
  ayahNumber: number;
  source: "MANUAL" | "VOICE";
  expectedVersion: number;
  confirmLargeJump?: boolean;
  confirmEarly?: boolean;
}

export type LogOutcome =
  | { outcome: "CREATED" | "REPLAY"; log: LogDTO; progress: ProgressDTO }
  | { outcome: "NO_CHANGE"; progress: ProgressDTO };

export async function createLog(args: { journeyId: string; sessionId: string; idempotencyKey: string; input: LogInput }): Promise<LogOutcome> {
  const { journeyId, input } = args;
  if ((await hit(`log:${journeyId}`, 600)) > 60) {
    throw new ApiError(429, "RATE_LIMITED", "Terlalu banyak pencatatan. Coba lagi beberapa saat lagi.", { retryAfterSeconds: 600 });
  }
  const keyDigest = sha256(`log:${args.idempotencyKey}`);
  const payloadDigest = sha256(
    canonicalJson({
      surahNumber: input.surahNumber,
      ayahNumber: input.ayahNumber,
      source: input.source,
      expectedVersion: input.expectedVersion,
      confirmLargeJump: !!input.confirmLargeJump,
      confirmEarly: !!input.confirmEarly,
    }),
  );

  return db.$transaction(async (tx) => {
    // Row lock: all writers for this journey are serialised.
    await tx.$queryRaw`SELECT id FROM "KhatamJourney" WHERE id = ${journeyId}::uuid FOR UPDATE`;
    const j = await tx.khatamJourney.findUniqueOrThrow({ where: { id: journeyId } });

    const existing = await tx.readingLog.findUnique({ where: { journeyId_requestKeyDigest: { journeyId, requestKeyDigest: keyDigest } } });
    if (existing) {
      if (existing.payloadDigest !== payloadDigest) {
        throw new ApiError(409, "IDEMPOTENCY_CONFLICT", "Permintaan ini tidak cocok dengan permintaan sebelumnya. Muat ulang dan coba lagi.");
      }
      await tx.trackerSession.update({ where: { id: args.sessionId }, data: { lastLogId: existing.id } });
      return { outcome: "REPLAY" as const, log: logToDTO(existing), progress: await buildProgress(j, tx) };
    }

    if (!isValidPosition(input.surahNumber, input.ayahNumber)) {
      throw new ApiError(400, "INVALID_POSITION", "Surat atau ayat tidak valid.");
    }
    if (j.completedAt || j.versesRead >= TOTAL_VERSES) {
      throw new ApiError(409, "COMPLETED", "Perjalanan khatam ini sudah selesai.", { progress: await buildProgress(j, tx) });
    }

    const newIndex = globalIndex(input.surahNumber, input.ayahNumber);
    if (newIndex === j.versesRead) return { outcome: "NO_CHANGE" as const, progress: await buildProgress(j, tx) };
    if (newIndex < j.versesRead) {
      throw new ApiError(409, "BACKWARD", "Posisi ini lebih awal dari bacaan terakhir kamu.", { progress: await buildProgress(j, tx) });
    }
    if (input.expectedVersion !== j.version) {
      throw new ApiError(409, "STALE_VERSION", "Data sudah berubah. Tinjau kembali bacaan kamu.", { progress: await buildProgress(j, tx) });
    }

    const delta = newIndex - j.versesRead;
    const today = todayInJakarta();
    if (delta > LARGE_JUMP_THRESHOLD && !input.confirmLargeJump) {
      throw new ApiError(422, "LARGE_JUMP_CONFIRMATION_REQUIRED", "Konfirmasi bahwa kamu membaca secara berurutan sampai posisi ini.");
    }
    if (calendarDayDifference(iso(j.startDate), today) > 0 && !input.confirmEarly) {
      throw new ApiError(422, "EARLY_CONFIRMATION_REQUIRED", "Tanggal mulai belum tiba. Konfirmasi untuk mencatat bacaan lebih awal.");
    }

    const log = await tx.readingLog.create({
      data: {
        journeyId,
        previousGlobalIndex: j.versesRead,
        newGlobalIndex: newIndex,
        surahNumber: input.surahNumber,
        ayahNumber: input.ayahNumber,
        deltaVerses: delta,
        source: input.source,
        readingDate: new Date(`${today}T00:00:00.000Z`),
        requestKeyDigest: keyDigest,
        payloadDigest,
        resultingVersion: j.version + 1,
      },
    });
    const done = newIndex >= TOTAL_VERSES;
    const updated = await tx.khatamJourney.update({
      where: { id: journeyId },
      data: {
        versesRead: newIndex,
        lastReadSurah: input.surahNumber,
        lastReadAyah: input.ayahNumber,
        version: { increment: 1 },
        status: done ? "COMPLETED" : "ACTIVE",
        completedAt: done ? new Date() : null,
      },
    });
    await tx.trackerSession.update({ where: { id: args.sessionId }, data: { lastLogId: log.id } });
    return { outcome: "CREATED" as const, log: logToDTO(log), progress: await buildProgress(updated, tx) };
  });
}

export async function latestReceipt(auth: { journeyId: string; sessionId: string }): Promise<{ log: LogDTO; progress: ProgressDTO } | null> {
  const s = await db.trackerSession.findUnique({ where: { id: auth.sessionId }, select: { lastLogId: true } });
  if (!s?.lastLogId) return null;
  const log = await db.readingLog.findFirst({ where: { id: s.lastLogId, journeyId: auth.journeyId } });
  if (!log) return null;
  return { log: logToDTO(log), progress: await getProgress(auth.journeyId) };
}
