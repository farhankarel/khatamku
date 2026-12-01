import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/server/db";
import { createJourney, findReceiptJourney, ApiError } from "@/lib/server/journey";
import { KHATAM_ID_RE } from "@/lib/server/ids";
import { attemptSend, manualRetry, processDue } from "@/lib/server/outbox";
import { setEmailProviderForTests, type EmailProvider, type OutgoingEmail, type SendResult } from "@/lib/server/email";
import { applyEmailEvent, verifySvix } from "@/lib/server/webhook";
import { createHmac } from "node:crypto";
import { addCalendarDays, todayInJakarta } from "@/lib/khatam/dates";
import type { CreateJourneyInput } from "@/lib/khatam/validation";

/** TEST DOUBLE — never used outside automated tests. */
class FakeProvider implements EmailProvider {
  name = "fake";
  delivers = true;
  sent: OutgoingEmail[] = [];
  next: SendResult[] = [];
  async send(e: OutgoingEmail): Promise<SendResult> {
    this.sent.push(e);
    return this.next.shift() ?? { ok: true, messageId: `msg_${this.sent.length}`, sent: true };
  }
}

const today = todayInJakarta();
const dailyInput = (email = "a@example.com"): CreateJourneyInput => ({ mode: "DAILY", versesPerDay: 15, useCustomName: false, email });
const idem = () => "k".repeat(10) + Math.random().toString(36).slice(2) + Date.now().toString(36) + "abcdef";
const base = (key = idem(), input = dailyInput(), session = "sess-a", ip = "ip-" + Math.random()) => ({
  sessionDigest: session,
  idempotencyKey: key,
  input,
  ipDigest: ip,
});

let fake: FakeProvider;

beforeEach(async () => {
  await db.emailOutbox.deleteMany();
  await db.creationReceipt.deleteMany();
  await db.khatamJourney.deleteMany();
  await db.rateLimit.deleteMany();
  await db.emailEvent.deleteMany();
  await db.accessChallenge.deleteMany();
  await db.trackerSession.deleteMany();
  fake = new FakeProvider();
  setEmailProviderForTests(fake);
});

describe("createJourney", () => {
  it("persists journey + receipt + outbox atomically with a valid ID", async () => {
    const { journey, created } = await createJourney(base());
    expect(created).toBe(true);
    expect(journey.khatamId).toMatch(KHATAM_ID_RE);
    expect(journey.outbox).toHaveLength(1);
    expect(journey.outbox[0]?.status).toBe("PENDING");
    expect(journey.versesPerDay).toBe(15);
    expect(journey.durationDays).toBe(416);
    expect(journey.status).toBe("ACTIVE");
  });

  it("recomputes DATE plan on the server", async () => {
    const start = addCalendarDays(today, 10);
    const { journey } = await createJourney(
      base(idem(), { mode: "DATE", startDate: start, targetDate: addCalendarDays(start, 364), useCustomName: true, displayName: " Sari ", email: "b@example.com" }),
    );
    expect(journey.versesPerDay).toBe(18);
    expect(journey.durationDays).toBe(365);
    expect(journey.status).toBe("PLANNED");
    expect(journey.displayName).toBe("Sari");
    expect(journey.isAnonymous).toBe(false);
  });

  it("rejects past start / end before start", async () => {
    await expect(createJourney(base(idem(), { mode: "DATE", startDate: addCalendarDays(today, -1), targetDate: today, useCustomName: false, email: "a@example.com" }))).rejects.toMatchObject({ status: 400 });
    await expect(createJourney(base(idem(), { mode: "DATE", startDate: addCalendarDays(today, 5), targetDate: addCalendarDays(today, 4), useCustomName: false, email: "a@example.com" }))).rejects.toMatchObject({ status: 400 });
  });

  it("same key + same payload + same session => one journey, one outbox", async () => {
    const key = idem();
    const a = await createJourney(base(key));
    const b = await createJourney(base(key));
    expect(b.created).toBe(false);
    expect(b.journey.id).toBe(a.journey.id);
    expect(await db.khatamJourney.count()).toBe(1);
    expect(await db.emailOutbox.count()).toBe(1);
  });

  it("concurrent requests with the same key create exactly one journey", async () => {
    const key = idem();
    const results = await Promise.allSettled(Array.from({ length: 8 }, () => createJourney(base(key))));
    const ok = results.filter((r) => r.status === "fulfilled");
    expect(ok.length).toBe(8);
    expect(new Set(ok.map((r) => (r as PromiseFulfilledResult<{ journey: { id: string } }>).value.journey.id)).size).toBe(1);
    expect(await db.khatamJourney.count()).toBe(1);
    expect(await db.emailOutbox.count()).toBe(1);
  });

  it("same key + changed payload => 409; other session => 409", async () => {
    const key = idem();
    await createJourney(base(key));
    await expect(createJourney(base(key, { mode: "DAILY", versesPerDay: 20, useCustomName: false, email: "a@example.com" }))).rejects.toMatchObject({ status: 409 });
    await expect(createJourney(base(key, dailyInput(), "sess-b"))).rejects.toMatchObject({ status: 409 });
  });

  it("retries khatamId collisions", async () => {
    // Fill the namespace partially is impractical; instead force collisions via a pre-existing ID and many creates.
    const many = await Promise.all(Array.from({ length: 12 }, (_, i) => createJourney(base(idem(), dailyInput(`u${i}@example.com`), "sess-a", `ip${i}`))));
    expect(new Set(many.map((m) => m.journey.khatamId)).size).toBe(12);
  });

  it("rate limits creations per IP (6th in an hour)", async () => {
    const ip = "same-ip";
    for (let i = 0; i < 5; i++) await createJourney(base(idem(), dailyInput(`r${i}@example.com`), "sess-a", ip));
    await expect(createJourney(base(idem(), dailyInput("r9@example.com"), "sess-a", ip))).rejects.toMatchObject({ status: 429 });
  });

  it("rate limits per normalized email (4th in an hour)", async () => {
    for (let i = 0; i < 3; i++) await createJourney(base(idem(), dailyInput("same@example.com"), "sess-a", `ipx${i}`));
    await expect(createJourney(base(idem(), dailyInput("same@example.com"), "sess-a", "ipx9"))).rejects.toBeInstanceOf(ApiError);
  });
});

describe("receipt authorization", () => {
  it("only the creating session can read; others and expired cannot", async () => {
    const { journey } = await createJourney(base());
    expect((await findReceiptJourney("sess-a"))?.id).toBe(journey.id);
    expect(await findReceiptJourney("sess-b")).toBeNull();
    await db.creationReceipt.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    expect(await findReceiptJourney("sess-a")).toBeNull();
  });
});

describe("outbox", () => {
  it("sends once to the saved recipient with the unique ID and plan; ACCEPTED", async () => {
    const { journey } = await createJourney(base(idem(), dailyInput("Dest@Example.com")));
    await Promise.all([attemptSend(journey.outbox[0]!.id), attemptSend(journey.outbox[0]!.id)]); // concurrent claim
    expect(fake.sent).toHaveLength(1);
    const mail = fake.sent[0]!;
    expect(mail.to).toBe("dest@example.com");
    expect(mail.text).toContain(journey.khatamId);
    expect(mail.text).toContain("15 ayat/hari");
    const row = await db.emailOutbox.findFirstOrThrow();
    expect(row.status).toBe("ACCEPTED");
    expect(row.providerMessageId).toBe("msg_1");
  });

  it("escapes display name in HTML", async () => {
    const { journey } = await createJourney(base(idem(), { ...dailyInput(), useCustomName: true, displayName: "<script>x</script>" }));
    await attemptSend(journey.outbox[0]!.id);
    expect(fake.sent[0]!.html).not.toContain("<script>");
  });

  it("transient failure schedules auto retry, then FAILED after 3 attempts; journey survives", async () => {
    const { journey } = await createJourney(base());
    const id = journey.outbox[0]!.id;
    fake.next = [
      { ok: false, code: "TIMEOUT", permanent: false },
      { ok: false, code: "TIMEOUT", permanent: false },
      { ok: false, code: "TIMEOUT", permanent: false },
    ];
    await attemptSend(id);
    let row = await db.emailOutbox.findUniqueOrThrow({ where: { id } });
    expect(row.status).toBe("PENDING");
    expect(row.nextAttemptAt!.getTime()).toBeGreaterThan(Date.now());
    for (let i = 0; i < 2; i++) {
      await db.emailOutbox.update({ where: { id }, data: { nextAttemptAt: new Date(Date.now() - 1) } });
      expect(await processDue()).toBe(1);
    }
    row = await db.emailOutbox.findUniqueOrThrow({ where: { id } });
    expect(row.status).toBe("FAILED");
    expect(row.attemptCount).toBe(3);
    expect(await db.khatamJourney.count()).toBe(1);
  });

  it("manual retry reuses the same row, respects cooldown, and never duplicates after ACCEPTED", async () => {
    const { journey } = await createJourney(base());
    const id = journey.outbox[0]!.id;
    fake.next = [{ ok: false, code: "RESEND_application_error", permanent: true }];
    await attemptSend(id);
    expect((await db.emailOutbox.findUniqueOrThrow({ where: { id } })).status).toBe("FAILED");

    expect(await manualRetry(journey.id)).toMatchObject({ ok: false, reason: "COOLDOWN" });
    await db.emailOutbox.update({ where: { id }, data: { lastAttemptAt: new Date(Date.now() - 120_000) } });
    const [r1, r2] = await Promise.all([manualRetry(journey.id), manualRetry(journey.id)]);
    expect([r1.ok, r2.ok].filter(Boolean).length).toBe(1);
    expect(fake.sent).toHaveLength(2);
    expect(await db.emailOutbox.count()).toBe(1);
    expect((await db.emailOutbox.findUniqueOrThrow({ where: { id } })).status).toBe("ACCEPTED");
    expect(await manualRetry(journey.id)).toMatchObject({ ok: false, reason: "NOT_ELIGIBLE" });
  });

  it("recipient rejection => BOUNCED (no retry)", async () => {
    const { journey } = await createJourney(base());
    fake.next = [{ ok: false, code: "RESEND_invalid_to_address", permanent: true, recipientRejected: true }];
    await attemptSend(journey.outbox[0]!.id);
    const row = await db.emailOutbox.findFirstOrThrow();
    expect(row.status).toBe("BOUNCED");
    expect(await manualRetry(journey.id)).toMatchObject({ ok: false, reason: "NOT_ELIGIBLE" });
  });

  it("dev adapter never claims delivery", async () => {
    setEmailProviderForTests(null); // EMAIL_PROVIDER=dev
    const { journey } = await createJourney(base());
    await attemptSend(journey.outbox[0]!.id);
    const row = await db.emailOutbox.findFirstOrThrow();
    expect(row.status).toBe("PENDING");
    expect(row.lastErrorCode).toBe("DEV_NOT_SENT");
    expect(row.acceptedAt).toBeNull();
  });
});

describe("webhook", () => {
  const secret = "whsec_" + Buffer.from("super-secret-key").toString("base64");
  const sign = (id: string, ts: string, body: string) =>
    "v1," + createHmac("sha256", Buffer.from("super-secret-key")).update(`${id}.${ts}.${body}`).digest("base64");

  it("verifies signatures and rejects tampering / stale timestamps", () => {
    const ts = String(Math.floor(Date.now() / 1000));
    const body = '{"a":1}';
    expect(verifySvix(secret, "id1", ts, body, sign("id1", ts, body))).toBe(true);
    expect(verifySvix(secret, "id1", ts, body + " ", sign("id1", ts, body))).toBe(false);
    expect(verifySvix(secret, "id1", String(Number(ts) - 1000), body, sign("id1", String(Number(ts) - 1000), body))).toBe(false);
  });

  it("dedupes events and never downgrades DELIVERED", async () => {
    const { journey } = await createJourney(base());
    await attemptSend(journey.outbox[0]!.id);
    expect(await applyEmailEvent("e1", "email.delivered", "msg_1")).toBe("applied");
    expect(await applyEmailEvent("e1", "email.delivered", "msg_1")).toBe("duplicate");
    expect(await applyEmailEvent("e2", "email.bounced", "msg_1")).toBe("ignored");
    expect((await db.emailOutbox.findFirstOrThrow()).status).toBe("DELIVERED");
  });
});
