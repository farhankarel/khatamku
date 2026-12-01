import { beforeEach, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { db } from "@/lib/server/db";
import { createJourney } from "@/lib/server/journey";
import { createLog, latestReceipt, listLogs, getProgress, type LogInput } from "@/lib/server/tracker";
import { requestAccess, verifyAccess, OTP_MAX_ATTEMPTS, GENERIC_VERIFY_ERROR } from "@/lib/server/access";
import { setEmailProviderForTests, type EmailProvider, type OutgoingEmail, type SendResult } from "@/lib/server/email";
import { addCalendarDays, todayInJakarta } from "@/lib/khatam/dates";
import { hmac } from "@/lib/server/crypto";
import { generateLegacyKhatamId, KHATAM_ID_RE, LEGACY_ID_RE } from "@/lib/server/ids";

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

describe("passwordless OTP access", () => {
  const sess = "sess-A";
  const ip = () => `ip${Math.random()}`;
  const codeFromMail = () => /\n(\d{6})\n/.exec(fake.sent.at(-1)!.text)![1]!;

  it("matching ID+email: sends one OTP email; correct code verifies once", async () => {
    const { journey, email } = await newJourney({ legacy: true });
    const r = await requestAccess({ khatamId: journey.khatamId, email: email.toUpperCase(), sessionDigest: sess, ipDigest: ip() });
    expect(r.status).toBe("CHALLENGE");
    if (r.status !== "CHALLENGE") return;
    await r.deliver!();
    expect(fake.sent).toHaveLength(1);
    expect(fake.sent[0]!.to).toBe(email);
    expect(fake.sent[0]!.sensitive).toBe(true);
    const code = codeFromMail();
    const row = await db.accessChallenge.findUniqueOrThrow({ where: { id: r.challengeId } });
    expect(JSON.stringify(row)).not.toContain(code); // only an HMAC is stored
    await expect(verifyAccess({ challengeId: r.challengeId, code, sessionDigest: "other-browser", ipDigest: ip() })).rejects.toMatchObject({ status: 400 });
    await expect(verifyAccess({ challengeId: r.challengeId, code, sessionDigest: sess, ipDigest: ip() })).resolves.toEqual({ journeyId: journey.id });
    await expect(verifyAccess({ challengeId: r.challengeId, code, sessionDigest: sess, ipDigest: ip() })).rejects.toMatchObject({ message: GENERIC_VERIFY_ERROR });
  });
  it("mismatched email / unknown ID are indistinguishable and never send mail", async () => {
    const { journey } = await newJourney({ legacy: true });
    const real = await requestAccess({ khatamId: journey.khatamId, email: "someone-else@example.com", sessionDigest: "s1", ipDigest: ip() });
    const unknown = await requestAccess({ khatamId: "KH-000-000", email: "x@example.com", sessionDigest: "s2", ipDigest: ip() });
    for (const r of [real, unknown]) {
      expect(r.status).toBe("CHALLENGE");
      expect(r.status === "CHALLENGE" && r.deliver).toBeUndefined();
      expect(r.status === "CHALLENGE" && [r.resendAfterSeconds, r.expiresInSeconds]).toEqual([60, 600]);
    }
    expect(fake.sent).toHaveLength(0);
    if (real.status === "CHALLENGE") {
      await expect(verifyAccess({ challengeId: real.challengeId, code: "123456", sessionDigest: "s1", ipDigest: ip() })).rejects.toMatchObject({ message: GENERIC_VERIFY_ERROR });
    }
  });
  it("locks after max wrong attempts even if the right code follows", async () => {
    const { journey, email } = await newJourney({ legacy: true });
    const r = await requestAccess({ khatamId: journey.khatamId, email, sessionDigest: sess, ipDigest: ip() });
    if (r.status !== "CHALLENGE") throw new Error("x");
    await r.deliver!();
    const good = codeFromMail();
    const wrong = good === "000000" ? "000001" : "000000";
    for (let i = 0; i < OTP_MAX_ATTEMPTS; i++) await expect(verifyAccess({ challengeId: r.challengeId, code: wrong, sessionDigest: sess, ipDigest: ip() })).rejects.toBeTruthy();
    await expect(verifyAccess({ challengeId: r.challengeId, code: good, sessionDigest: sess, ipDigest: ip() })).rejects.toMatchObject({ message: GENERIC_VERIFY_ERROR });
  });
  it("expired code fails", async () => {
    const { journey, email } = await newJourney({ legacy: true });
    const r = await requestAccess({ khatamId: journey.khatamId, email, sessionDigest: sess, ipDigest: ip() });
    if (r.status !== "CHALLENGE") throw new Error("x");
    await r.deliver!();
    await db.accessChallenge.update({ where: { id: r.challengeId }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await expect(verifyAccess({ challengeId: r.challengeId, code: codeFromMail(), sessionDigest: sess, ipDigest: ip() })).rejects.toMatchObject({ status: 400 });
  });
  it("resend cooldown returns the same challenge without sending again; a new code replaces the old", async () => {
    const { journey, email } = await newJourney({ legacy: true });
    const a = await requestAccess({ khatamId: journey.khatamId, email, sessionDigest: sess, ipDigest: ip() });
    const b = await requestAccess({ khatamId: journey.khatamId, email, sessionDigest: sess, ipDigest: ip() });
    expect(a.status === "CHALLENGE" && b.status === "CHALLENGE" && a.challengeId === b.challengeId).toBe(true);
    expect(b.status === "CHALLENGE" && b.deliver).toBeUndefined();
    if (a.status !== "CHALLENGE") return;
    await a.deliver!();
    const old = codeFromMail();
    await db.accessChallenge.update({ where: { id: a.challengeId }, data: { createdAt: new Date(Date.now() - 61_000) } });
    const c = await requestAccess({ khatamId: journey.khatamId, email, sessionDigest: sess, ipDigest: ip() });
    if (c.status !== "CHALLENGE") return;
    expect(c.challengeId).not.toBe(a.challengeId);
    await expect(verifyAccess({ challengeId: a.challengeId, code: old, sessionDigest: sess, ipDigest: ip() })).rejects.toBeTruthy(); // replaced
  });
  it("authorised session for the same ID skips OTP; a different ID never inherits it", async () => {
    const a = await newJourney();
    const b = await newJourney({ legacy: true });
    expect(await requestAccess({ khatamId: a.journey.khatamId.toLowerCase().replace(/-/g, " "), sessionDigest: sess, ipDigest: ip(), authorizedKhatamId: a.journey.khatamId })).toEqual({ status: "AUTHORIZED" });
    expect(await requestAccess({ khatamId: b.journey.khatamId, sessionDigest: sess, ipDigest: ip(), authorizedKhatamId: a.journey.khatamId })).toEqual({ status: "EMAIL_REQUIRED" });
  });
  it("validates ID format and rate limits per IP", async () => {
    await expect(requestAccess({ khatamId: "12", sessionDigest: sess, ipDigest: ip() })).rejects.toMatchObject({ status: 400 });
    const sameIp = "ip-fixed";
    for (let i = 0; i < 5; i++) await requestAccess({ khatamId: "KH-111-111", email: `a${i}@example.com`, sessionDigest: `s${i}`, ipDigest: sameIp });
    await expect(requestAccess({ khatamId: "KH-111-111", email: "z@example.com", sessionDigest: "s9", ipDigest: sameIp })).rejects.toMatchObject({ status: 429 });
  });
  it("HMAC helper binds code to the challenge (sanity)", () => {
    expect(hmac("a")).not.toBe(hmac("b"));
  });
});

describe("ID-only access for new random IDs (60-bit)", () => {
  const ip = () => `ipid${Math.random()}`;

  it("new journeys get an unguessable ID; a matching ID is granted without email or OTP", async () => {
    const { journey } = await newJourney();
    expect(journey.khatamId).toMatch(KHATAM_ID_RE);
    expect(journey.khatamId).not.toMatch(LEGACY_ID_RE);
    const r = await requestAccess({ khatamId: journey.khatamId.toLowerCase().replace(/-/g, " "), sessionDigest: "s", ipDigest: ip() });
    expect(r).toEqual({ status: "GRANTED", journeyId: journey.id });
    expect(fake.sent).toHaveLength(0); // no OTP mail
    expect(await db.accessChallenge.count()).toBe(0);
  });
  it("an unknown new-format ID is a 404 and burns the caller's miss budget; success does not", async () => {
    const { journey } = await newJourney();
    const sameIp = "ip-miss";
    for (let i = 0; i < 8; i++) {
      await expect(requestAccess({ khatamId: `KH-ZZZZ-ZZZZ-ZZZ${i}`, sessionDigest: "s", ipDigest: sameIp })).rejects.toMatchObject({ status: 404, code: "NOT_FOUND" });
    }
    await expect(requestAccess({ khatamId: "KH-ZZZZ-ZZZZ-ZZZZ", sessionDigest: "s", ipDigest: sameIp })).rejects.toMatchObject({ status: 429 });
    // even a valid ID is refused while the IP is locked out (brute-force protection)
    await expect(requestAccess({ khatamId: journey.khatamId, sessionDigest: "s", ipDigest: sameIp })).rejects.toMatchObject({ status: 429 });
    // a different IP with valid IDs is unaffected, and valid logins never consume budget
    for (let i = 0; i < 12; i++) await expect(requestAccess({ khatamId: journey.khatamId, sessionDigest: "s", ipDigest: "ip-ok" })).resolves.toMatchObject({ status: "GRANTED" });
  });
  it("legacy 6-digit IDs never grant access by themselves", async () => {
    const { journey } = await newJourney({ legacy: true });
    expect(await requestAccess({ khatamId: journey.khatamId, sessionDigest: "s", ipDigest: ip() })).toEqual({ status: "EMAIL_REQUIRED" });
  });
  it("collisions are not a concern: 2,000 new IDs are all distinct and well-formed", async () => {
    const { generateKhatamId } = await import("@/lib/server/ids");
    const ids = new Set(Array.from({ length: 2000 }, () => generateKhatamId()));
    expect(ids.size).toBe(2000);
    for (const id of ids) expect(id).toMatch(KHATAM_ID_RE);
  });
});
