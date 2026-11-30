import { findReceiptJourney, summarizeReceipt } from "@/lib/server/journey";
import { manualRetry } from "@/lib/server/outbox";
import { db } from "@/lib/server/db";
import { isSameOrigin, json, problem } from "@/lib/server/http";
import { getSessionDigest } from "@/lib/server/session";

export const runtime = "nodejs";

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return problem(403, "FORBIDDEN", "Permintaan tidak diizinkan.");
  const sessionDigest = await getSessionDigest();
  const journey = sessionDigest ? await findReceiptJourney(sessionDigest) : null;
  if (!journey) return problem(401, "NO_RECEIPT", "Tidak ada sesi pembuatan yang aktif.");

  const outcome = await manualRetry(journey.id);
  if (!outcome.ok) {
    if (outcome.reason === "NOT_ELIGIBLE") return problem(409, "NOT_ELIGIBLE", "Email tidak perlu dikirim ulang.");
    const msg = outcome.reason === "COOLDOWN" ? "Tunggu sebentar sebelum mengirim ulang." : "Batas kirim ulang hari ini sudah tercapai.";
    return problem(429, "RETRY_LIMITED", msg, { retryAfterSeconds: outcome.retryAfterSeconds }, { "Retry-After": String(outcome.retryAfterSeconds ?? 60) });
  }
  const fresh = await db.khatamJourney.findUniqueOrThrow({ where: { id: journey.id }, include: { outbox: true } });
  return json(summarizeReceipt(fresh));
}
