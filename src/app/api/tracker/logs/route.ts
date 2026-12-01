import { z } from "zod";
import { handleError, parseBody, requireAuth } from "@/lib/server/api-helpers";
import { isSameOrigin, json, problem } from "@/lib/server/http";
import { createLog, listLogs } from "@/lib/server/tracker";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const auth = await requireAuth();
    const cursor = new URL(req.url).searchParams.get("cursor");
    return json(await listLogs(auth.journeyId, cursor));
  } catch (e) {
    return handleError(e);
  }
}

const schema = z
  .object({
    surahNumber: z.number().int(),
    ayahNumber: z.number().int(),
    source: z.enum(["MANUAL", "VOICE"]),
    expectedVersion: z.number().int().min(0),
    confirmLargeJump: z.boolean().optional(),
    confirmEarly: z.boolean().optional(),
  })
  .strict();

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return problem(403, "FORBIDDEN", "Permintaan tidak diizinkan.");
  try {
    const auth = await requireAuth(); // the journey comes from the session, never from the client
    const key = req.headers.get("idempotency-key") ?? "";
    if (key.length < 22 || key.length > 128 || !/^[A-Za-z0-9_-]+$/.test(key)) throw Object.assign(new Error("key"), {});
    const input = await parseBody(req, schema);
    const r = await createLog({ journeyId: auth.journeyId, sessionId: auth.sessionId, idempotencyKey: key, input });
    if (r.outcome === "NO_CHANGE") return json({ outcome: "NO_CHANGE", message: "Bacaan ini sudah tercatat.", progress: r.progress }, 200);
    return json({ outcome: r.outcome, log: r.log, progress: r.progress }, r.outcome === "CREATED" ? 201 : 200);
  } catch (e) {
    if ((e as Error).message === "key") return problem(400, "BAD_IDEMPOTENCY_KEY", "Permintaan tidak valid.");
    return handleError(e);
  }
}
