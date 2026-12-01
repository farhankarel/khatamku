import { beforeEach, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { db } from "@/lib/server/db";
import { createJourney } from "@/lib/server/journey";
import { createLog, latestReceipt, listLogs, getProgress, type LogInput } from "@/lib/server/tracker";
import { loginWithId, MAX_ID_MISSES } from "@/lib/server/access";
import { setEmailProviderForTests, type EmailProvider, type OutgoingEmail, type SendResult } from "@/lib/server/email";
import { addCalendarDays, todayInJakarta } from "@/lib/khatam/dates";
import { generateKhatamId, generateLegacyKhatamId, KHATAM_ID_RE, LEGACY6_ID_RE } from "@/lib/server/ids";

/** TEST DOUBLE — automated tests only. */
class FakeProvider implements EmailProvider {
  name = "fake";
  delivers = true;
  sent: OutgoingEmail[] = [];
  async send(e: OutgoingEmail): Promise<SendResult> {
    this.sent.push(e);
    return { ok: true, messageId: `m${this.sent.length}`, sent: true };
  }
}

const today = todayInJakarta();
const key = () => "k".repeat(12) + randomUUID().replace(/-/g, "");
let fake: FakeProvider;
let n = 0;

async function newJourney(opts: { baseline?: [number, number]; start?: string; mode?: "DAILY" | "DATE"; email?: string; legacy?: boolean } = {}) {
  const email = opts.email ?? `t${Date.now()}${++n}@example.com`;
  const startPosition = opts.baseline ? { type: "RESUME" as const, surahNumber: opts.baseline[0], ayahNumber: opts.baseline[1] } : { type: "BEGINNING" as const };
  const input =
    opts.mode === "DATE"
      ? { mode: "DATE" as const, startDate: opts.start ?? today, targetDate: addCalendarDays(opts.start ?? today, 364), startPosition, useCustomName: false, email }
      : { mode: "DAILY" as const, versesPerDay: 20, startPosition, useCustomName: false, email };
  let { journey } = await createJourney({ sessionDigest: "creator", idempotencyKey: key(), input, ipDigest: `ip${Math.random()}` });
  if (opts.legacy) {
    // Simulate a pre-existing v1 journey: guessable 6-digit ID.
    journey = { ...journey, khatamId: generateLegacyKhatamId() };
    await db.khatamJourney.update({ where: { id: journey.id }, data: { khatamId: journey.khatamId } });
  }
  const session = await db.trackerSession.create({ data: { journeyId: journey.id, tokenDigest: randomUUID(), expiresAt: new Date(Date.now() + 3600_000) } });
  return { journey, session, email };
}
const log = (j: { journey: { id: string }; session: { id: string } }, input: Partial<LogInput> & { surahNumber: number; ayahNumber: number }, k = key()) =>
  createLog({ journeyId: j.journey.id, sessionId: j.session.id, idempotencyKey: k, input: { source: "MANUAL", expectedVersion: 0, ...input } });

beforeEach(async () => {
  for (const t of ["readingLog", "accessChallenge", "trackerSession", "emailOutbox", "creationReceipt", "khatamJourney", "rateLimit", "emailEvent"] as const) {
    await (db[t] as unknown as { deleteMany: () => Promise<unknown> }).deleteMany();
  }
  fake = new FakeProvider();
  setEmailProviderForTests(fake);
});

describe("creation with baseline", () => {
  it("resume Al-Baqarah 100 => baseline 107, bookmark stored, DATE 17/day", async () => {
    const { journey } = await newJourney({ baseline: [2, 100], mode: "DATE", start: addCalendarDays(today, 0) });
    expect(journey.baselineVersesRead).toBe(107);
    expect(journey.versesRead).toBe(107);
    expect([journey.baselineSurah, journey.baselineAyah, journey.lastReadSurah, journey.lastReadAyah]).toEqual([2, 100, 2, 100]);
    expect(journey.versesPerDay).toBe(17);
    expect(journey.version).toBe(0);
    expect(journey.metadataVersion).toBe("tanzil-hafs-6236-v1");
    expect(await db.readingLog.count()).toBe(0); // baseline is not a fabricated log
  });
  it("legacy payload (no startPosition) defaults to the beginning", async () => {
    const { journey } = await createJourney({ sessionDigest: "c", idempotencyKey: key(), ipDigest: "x", input: { mode: "DAILY", versesPerDay: 20, useCustomName: false, email: "legacy@example.com" } });
    expect([journey.baselineVersesRead, journey.versesRead, journey.lastReadSurah, journey.durationDays]).toEqual([0, 0, null, 312]);
  });
  it("rejects a completed baseline (An-Nas 6)", async () => {
    await expect(newJourney({ baseline: [114, 6] })).rejects.toMatchObject({ status: 400 });
    expect(await db.khatamJourney.count()).toBe(0);
  });
});

describe("logging (PRD fixtures)", () => {
  it("baseline 107 then Al-Baqarah 120 => +20, 127 read, 6109 remaining, todayRemaining 0", async () => {
    const j = await newJourney({ baseline: [2, 100] });
    const r = await log(j, { surahNumber: 2, ayahNumber: 120 });
    expect(r.outcome).toBe("CREATED");
    if (r.outcome !== "CREATED") return;
    expect(r.log.deltaVerses).toBe(20);
    expect(r.progress.current.versesRead).toBe(127);
    expect(r.progress.snapshot.remainingVerses).toBe(6109);
    expect(r.progress.snapshot.todayRead).toBe(20);
    expect(r.progress.snapshot.todayRemaining).toBe(0);
    expect(r.progress.current.next).toEqual({ surahNumber: 2, ayahNumber: 121 });
    expect(r.progress.version).toBe(1);
    expect(r.progress.snapshot.projectedFinishDate).toBe(addCalendarDays(today, 306));
  });
  it("two same-day logs +10 and +5 on DAILY 20", async () => {
    const j = await newJourney({ baseline: [2, 100] });
    await log(j, { surahNumber: 2, ayahNumber: 110 });
    await log(j, { surahNumber: 2, ayahNumber: 115, expectedVersion: 1 });
    const p = await getProgress(j.journey.id);
    expect([p.snapshot.todayRead, p.snapshot.todayRemaining]).toEqual([15, 5]);
  });
  it("cross-surah boundary: Baqarah 286 -> Ali 'Imran 1 is +1", async () => {
    const j = await newJourney({ baseline: [2, 286] });
    const r = await log(j, { surahNumber: 3, ayahNumber: 1 });
    expect(r.outcome === "CREATED" && r.log.deltaVerses).toBe(1);
  });
  it("same position => NO_CHANGE and no log; backward => 409; invalid => 400", async () => {
    const j = await newJourney({ baseline: [2, 100] });
    expect((await log(j, { surahNumber: 2, ayahNumber: 100 })).outcome).toBe("NO_CHANGE");
    await expect(log(j, { surahNumber: 2, ayahNumber: 50 })).rejects.toMatchObject({ status: 409, code: "BACKWARD" });
    for (const [s, a] of [[0, 1], [115, 1], [2, 0], [2, 287], [2, 1.5]]) {
      await expect(log(j, { surahNumber: s!, ayahNumber: a! })).rejects.toMatchObject({ status: 400 });
    }
    expect(await db.readingLog.count()).toBe(0);
    expect((await db.khatamJourney.findUniqueOrThrow({ where: { id: j.journey.id } })).version).toBe(0);
  });
  it("large jump and early start need explicit confirmation", async () => {
    const j = await newJourney();
    await expect(log(j, { surahNumber: 3, ayahNumber: 100 })).rejects.toMatchObject({ status: 422, code: "LARGE_JUMP_CONFIRMATION_REQUIRED" });
    expect((await log(j, { surahNumber: 3, ayahNumber: 100, confirmLargeJump: true })).outcome).toBe("CREATED");
    expect((await log(j, { surahNumber: 3, ayahNumber: 101, expectedVersion: 1 })).outcome).toBe("CREATED"); // small step needs no confirmation
    const future = await newJourney({ mode: "DATE", start: addCalendarDays(today, 10) });
    await expect(log(future, { surahNumber: 1, ayahNumber: 7 })).rejects.toMatchObject({ status: 422, code: "EARLY_CONFIRMATION_REQUIRED" });
    await log(future, { surahNumber: 1, ayahNumber: 7, confirmEarly: true });
    const row = await db.khatamJourney.findUniqueOrThrow({ where: { id: future.journey.id } });
    expect(row.status).toBe("ACTIVE");
    expect(row.startDate.toISOString().slice(0, 10)).toBe(addCalendarDays(today, 10)); // original start preserved
  });
  it("completes exactly at An-Nas 6, then rejects more logs", async () => {
    const j = await newJourney({ baseline: [114, 5] });
    const r = await log(j, { surahNumber: 114, ayahNumber: 6 });
    expect(r.outcome).toBe("CREATED");
    if (r.outcome !== "CREATED") return;
    expect([r.progress.snapshot.completed, r.progress.snapshot.percent, r.progress.snapshot.remainingVerses, r.progress.current.next]).toEqual([true, 100, 0, null]);
    expect(r.progress.completedAt).not.toBeNull();
    await expect(log(j, { surahNumber: 114, ayahNumber: 6 }, key())).rejects.toMatchObject({ status: 409, code: "COMPLETED" });
  });
});

describe("idempotency and concurrency", () => {
  it("same key + payload => REPLAY (one log); changed payload => 409", async () => {
    const j = await newJourney({ baseline: [2, 100] });
    const k = key();
    await log(j, { surahNumber: 2, ayahNumber: 120 }, k);
    const again = await log(j, { surahNumber: 2, ayahNumber: 120 }, k);
    expect(again.outcome).toBe("REPLAY");
    expect(again.outcome === "REPLAY" && again.progress.current.versesRead).toBe(127); // current, not stale
    await expect(log(j, { surahNumber: 2, ayahNumber: 125 }, k)).rejects.toMatchObject({ status: 409, code: "IDEMPOTENCY_CONFLICT" });
    expect(await db.readingLog.count()).toBe(1);
  });
  it("concurrent same-key requests create exactly one log", async () => {
    const j = await newJourney({ baseline: [2, 100] });
    const k = key();
    const rs = await Promise.all(Array.from({ length: 6 }, () => log(j, { surahNumber: 2, ayahNumber: 120 }, k)));
    expect(rs.filter((r) => r.outcome === "CREATED")).toHaveLength(1);
    expect(await db.readingLog.count()).toBe(1);
    expect((await getProgress(j.journey.id)).current.versesRead).toBe(127);
  });
  it("concurrent stale writers: one wins, others must reconfirm; no double counting", async () => {
    const j = await newJourney({ baseline: [2, 100] });
    const rs = await Promise.allSettled([110, 112, 114, 116].map((a) => log(j, { surahNumber: 2, ayahNumber: a })));
    const ok = rs.filter((r) => r.status === "fulfilled");
    const stale = rs.filter((r) => r.status === "rejected" && (r.reason as { code: string }).code === "STALE_VERSION" || r.status === "rejected" && (r.reason as { code: string }).code === "BACKWARD");
    expect(ok).toHaveLength(1);
    expect(stale).toHaveLength(3);
    const p = await getProgress(j.journey.id);
    expect(p.version).toBe(1);
    expect(p.current.versesRead).toBe(107 + (p.current.last!.ayahNumber - 100));
  });
  it("stale expectedVersion returns fresh state", async () => {
    const j = await newJourney({ baseline: [2, 100] });
    await log(j, { surahNumber: 2, ayahNumber: 110 });
    await expect(log(j, { surahNumber: 2, ayahNumber: 120, expectedVersion: 0 })).rejects.toMatchObject({ status: 409, code: "STALE_VERSION" });
  });
});

describe("history, isolation and receipts", () => {
  it("paginates newest-first with a stable cursor and only returns this journey", async () => {
    const a = await newJourney({ baseline: [2, 1] });
    const b = await newJourney({ baseline: [2, 1] });
    for (let i = 0; i < 12; i++) await log(a, { surahNumber: 2, ayahNumber: 2 + i, expectedVersion: i });
    await log(b, { surahNumber: 2, ayahNumber: 50 });
    const p1 = await listLogs(a.journey.id, null);
    expect(p1.items).toHaveLength(10);
    expect(p1.nextCursor).not.toBeNull();
    expect(p1.items[0]!.current.ayahNumber).toBe(13);
    const p2 = await listLogs(a.journey.id, p1.nextCursor);
    expect(p2.items).toHaveLength(2);
    expect(p2.nextCursor).toBeNull();
    expect([...p1.items, ...p2.items].every((l) => l.current.ayahNumber !== 50)).toBe(true);
    await expect(listLogs(a.journey.id, "garbage!!")).rejects.toMatchObject({ status: 400 });
  });
  it("latest receipt is bound to the committing session", async () => {
    const a = await newJourney({ baseline: [2, 100] });
    expect(await latestReceipt({ journeyId: a.journey.id, sessionId: a.session.id })).toBeNull();
    await log(a, { surahNumber: 2, ayahNumber: 120 });
    const r = await latestReceipt({ journeyId: a.journey.id, sessionId: a.session.id });
    expect(r?.log.deltaVerses).toBe(20);
    const other = await db.trackerSession.create({ data: { journeyId: a.journey.id, tokenDigest: randomUUID(), expiresAt: new Date(Date.now() + 3600_000) } });
    expect(await latestReceipt({ journeyId: a.journey.id, sessionId: other.id })).toBeNull();
  });
});

describe("Khatam-ID-only access (no email / OTP)", () => {
  const ip = () => `ipid${Math.random()}`;

  it("a new journey gets a KH-######## ID, and that ID alone is granted", async () => {
    const { journey } = await newJourney();
    expect(journey.khatamId).toMatch(KHATAM_ID_RE);
    const r = await loginWithId({ khatamId: journey.khatamId.toLowerCase().replace("-", " "), ipDigest: ip() });
    expect(r).toEqual({ status: "GRANTED", journeyId: journey.id });
    expect(fake.sent).toHaveLength(0); // nothing is emailed
  });
  it("existing IDs also open directly: 6-digit (v1) and 12-character (v3)", async () => {
    const six = await newJourney({ legacy: true });
    expect(six.journey.khatamId).toMatch(LEGACY6_ID_RE);
    expect(await loginWithId({ khatamId: six.journey.khatamId, ipDigest: ip() })).toEqual({ status: "GRANTED", journeyId: six.journey.id });
    expect(await loginWithId({ khatamId: six.journey.khatamId.replace(/\D/g, ""), ipDigest: ip() })).toMatchObject({ status: "GRANTED" }); // pasted digits

    const v3 = await newJourney();
    await db.khatamJourney.update({ where: { id: v3.journey.id }, data: { khatamId: "KH-7QX4-M2PD-9TRB" } });
    expect(await loginWithId({ khatamId: "kh 7qx4 m2pd 9trb", ipDigest: ip() })).toEqual({ status: "GRANTED", journeyId: v3.journey.id });
  });
  it("an authorised session for the same ID short-circuits; a different ID does not inherit it", async () => {
    const a = await newJourney();
    const b = await newJourney();
    expect(await loginWithId({ khatamId: a.journey.khatamId, ipDigest: ip(), authorizedKhatamId: a.journey.khatamId })).toEqual({ status: "AUTHORIZED" });
    expect(await loginWithId({ khatamId: b.journey.khatamId, ipDigest: ip(), authorizedKhatamId: a.journey.khatamId })).toEqual({ status: "GRANTED", journeyId: b.journey.id });
  });
  it("rejects malformed IDs (400) and unknown IDs (404)", async () => {
    await expect(loginWithId({ khatamId: "12", ipDigest: ip() })).rejects.toMatchObject({ status: 400, code: "BAD_ID" });
    await expect(loginWithId({ khatamId: "KH-00000000", ipDigest: ip() })).rejects.toMatchObject({ status: 404, code: "NOT_FOUND" });
  });
  it("brute force: wrong IDs lock the IP out (valid IDs too); valid logins never consume the budget", async () => {
    const { journey } = await newJourney();
    const sameIp = "ip-miss";
    for (let i = 0; i < MAX_ID_MISSES; i++) {
      await expect(loginWithId({ khatamId: `KH-0000000${i}`, ipDigest: sameIp })).rejects.toMatchObject({ status: 404 });
    }
    await expect(loginWithId({ khatamId: "KH-00000009", ipDigest: sameIp })).rejects.toMatchObject({ status: 429 });
    await expect(loginWithId({ khatamId: journey.khatamId, ipDigest: sameIp })).rejects.toMatchObject({ status: 429 });
    for (let i = 0; i < 30; i++) await expect(loginWithId({ khatamId: journey.khatamId, ipDigest: "ip-ok" })).resolves.toMatchObject({ status: "GRANTED" });
  });
  it("has a daily cap on top of the 15-minute window", async () => {
    const day = "ip-day";
    for (let w = 0; w < 5; w++) {
      await db.rateLimit.deleteMany({ where: { key: `idlogin:miss:${day}` } }); // simulate the short window rolling over
      for (let i = 0; i < MAX_ID_MISSES; i++) await expect(loginWithId({ khatamId: `KH-1000${w}00${i}`, ipDigest: day })).rejects.toMatchObject({ status: 404 });
    }
    await db.rateLimit.deleteMany({ where: { key: `idlogin:miss:${day}` } });
    await expect(loginWithId({ khatamId: "KH-20000000", ipDigest: day })).rejects.toMatchObject({ status: 429 });
  });
  it("2,000 generated IDs are all well-formed", () => {
    for (let i = 0; i < 2000; i++) expect(generateKhatamId()).toMatch(KHATAM_ID_RE);
  });
});
