import { z } from "zod";
import { verifyAccess } from "@/lib/server/access";
import { handleError, parseBody } from "@/lib/server/api-helpers";
import { clientIpDigest, isSameOrigin, json, problem } from "@/lib/server/http";
import { getSessionDigest } from "@/lib/server/session";
import { issueTrackerSession } from "@/lib/server/tracker-session";
import { db } from "@/lib/server/db";

export const runtime = "nodejs";

const schema = z.object({ challengeId: z.string().max(64), code: z.string().max(12), remember: z.boolean().optional() }).strict();

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return problem(403, "FORBIDDEN", "Permintaan tidak diizinkan.");
  try {
    const body = await parseBody(req, schema);
    const sessionDigest = await getSessionDigest();
    if (!sessionDigest) return problem(400, "INVALID_CODE", "Kode tidak valid atau sudah kedaluwarsa. Periksa kembali atau minta kode baru.");
    const { journeyId } = await verifyAccess({ challengeId: body.challengeId, code: body.code, sessionDigest, ipDigest: clientIpDigest(req) });
    await issueTrackerSession(journeyId, { remember: body.remember === true });
    const j = await db.khatamJourney.findUniqueOrThrow({ where: { id: journeyId }, select: { khatamId: true } });
    return json({ ok: true, khatamId: j.khatamId });
  } catch (e) {
    return handleError(e);
  }
}
