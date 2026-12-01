import { after } from "next/server";
import { z } from "zod";
import { requestAccess } from "@/lib/server/access";
import { handleError, parseBody } from "@/lib/server/api-helpers";
import { clientIpDigest, isSameOrigin, json, problem } from "@/lib/server/http";
import { ensureSession } from "@/lib/server/session";
import { getTrackerAuth, issueTrackerSession } from "@/lib/server/tracker-session";

export const runtime = "nodejs";

const schema = z.object({ khatamId: z.string().max(40), email: z.string().max(300).optional(), remember: z.boolean().optional() }).strict();

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return problem(403, "FORBIDDEN", "Permintaan tidak diizinkan.");
  try {
    const body = await parseBody(req, schema);
    const sessionDigest = await ensureSession();
    const auth = await getTrackerAuth();
    const r = await requestAccess({
      khatamId: body.khatamId,
      email: body.email,
      sessionDigest,
      ipDigest: clientIpDigest(req),
      authorizedKhatamId: auth?.khatamId ?? null,
    });
    if (r.status === "GRANTED") {
      await issueTrackerSession(r.journeyId, { remember: body.remember === true });
      return json({ status: "AUTHORIZED" });
    }
    if (r.status === "CHALLENGE") {
      // Deliver after responding so match / mismatch have the same latency.
      if (r.deliver) after(r.deliver);
      return json({ status: "CHALLENGE", challengeId: r.challengeId, resendAfterSeconds: r.resendAfterSeconds, expiresInSeconds: r.expiresInSeconds });
    }
    return json({ status: r.status });
  } catch (e) {
    return handleError(e);
  }
}
