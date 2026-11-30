import { createHmac } from "node:crypto";
import { db } from "./db";
import { safeEqual } from "./crypto";

/** Svix-style signature verification (used by Resend webhooks). */
export function verifySvix(secret: string, id: string, timestamp: string, body: string, signatureHeader: string, nowMs = Date.now()): boolean {
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(nowMs / 1000 - ts) > 300) return false;
  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const expected = createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest("base64");
  return signatureHeader
    .split(" ")
    .map((s) => s.split(",", 2))
    .some(([v, sig]) => v === "v1" && !!sig && safeEqual(sig, expected));
}

/** Applies an event idempotently; never downgrades DELIVERED/BOUNCED. */
export async function applyEmailEvent(eventId: string, type: string, messageId: string | null): Promise<"applied" | "duplicate" | "ignored"> {
  try {
    await db.emailEvent.create({ data: { providerEventId: eventId, type, providerMessageId: messageId } });
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") return "duplicate";
    throw e;
  }
  if (!messageId) return "ignored";
  if (type === "email.delivered") {
    const r = await db.emailOutbox.updateMany({
      where: { providerMessageId: messageId, status: { in: ["ACCEPTED", "PENDING", "SENDING", "FAILED"] } },
      data: { status: "DELIVERED", deliveredAt: new Date() },
    });
    return r.count ? "applied" : "ignored";
  }
  if (type === "email.bounced") {
    const r = await db.emailOutbox.updateMany({
      where: { providerMessageId: messageId, status: { in: ["ACCEPTED", "PENDING", "SENDING", "FAILED"] } },
      data: { status: "BOUNCED", lastErrorCode: "BOUNCED" },
    });
    return r.count ? "applied" : "ignored";
  }
  return "ignored";
}
