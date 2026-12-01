import { createJourneySchema } from "@/lib/khatam/validation";
import { ApiError, createJourney, summarize } from "@/lib/server/journey";
import { attemptSend } from "@/lib/server/outbox";
import { db } from "@/lib/server/db";
import { clientIpDigest, isSameOrigin, json, problem, readJson } from "@/lib/server/http";
import { getSessionDigest } from "@/lib/server/session";
import { issueTrackerSession } from "@/lib/server/tracker-session";

export const runtime = "nodejs";

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return problem(403, "FORBIDDEN", "Permintaan tidak diizinkan.");

  const sessionDigest = await getSessionDigest();
  if (!sessionDigest) return problem(401, "NO_SESSION", "Sesi tidak ditemukan. Muat ulang halaman dan coba lagi.");

  const key = req.headers.get("idempotency-key") ?? "";
  if (key.length < 22 || key.length > 128 || !/^[A-Za-z0-9_-]+$/.test(key)) {
    return problem(400, "BAD_IDEMPOTENCY_KEY", "Permintaan tidak valid.");
  }

  let body: unknown;
  try {
    body = await readJson(req);
  } catch {
    return problem(400, "BAD_BODY", "Permintaan tidak valid.");
  }

  const parsed = createJourneySchema.safeParse(body);
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const k = String(issue.path[0] ?? "_");
      fields[k] ??= issue.message;
    }
    return problem(400, "VALIDATION", "Data belum valid. Periksa kembali isian kamu.", { fields });
  }

  try {
    const { journey, created } = await createJourney({
      sessionDigest,
      idempotencyKey: key,
      input: parsed.data,
      ipDigest: clientIpDigest(req),
    });

    // Journey is committed: grant this browser a journey-scoped tracker session, so
    // "Mulai Tracking" works regardless of email delivery.
    await issueTrackerSession(journey.id);

    // Journey + outbox are committed. Attempt delivery; failures never undo the journey.
    const ob = journey.outbox[0];
    if (ob) {
      try {
        await attemptSend(ob.id);
      } catch {
        /* status remains honest in DB; worker will pick it up */
      }
    }
    const fresh = await db.khatamJourney.findUniqueOrThrow({ where: { id: journey.id }, include: { outbox: true } });
    return json(summarize(fresh), created ? 201 : 200);
  } catch (e) {
    if (e instanceof ApiError) {
      const headers: Record<string, string> = {};
      if (e.status === 429) headers["Retry-After"] = String(e.extra.retryAfterSeconds ?? 3600);
      return problem(e.status, e.code, e.message, e.extra, headers);
    }
    console.error("create journey failed", (e as Error).name);
    return problem(503, "TRANSIENT", "Terjadi gangguan pada server. Data kamu masih aman, silakan coba lagi.");
  }
}
