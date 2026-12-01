import { z } from "zod";
import { loginWithId } from "@/lib/server/access";
import { handleError, parseBody } from "@/lib/server/api-helpers";
import { clientIpDigest, isSameOrigin, json, problem } from "@/lib/server/http";
import { getTrackerAuth, issueTrackerSession } from "@/lib/server/tracker-session";

export const runtime = "nodejs";

const schema = z.object({ khatamId: z.string().max(40), remember: z.boolean().optional() }).strict();

/** Khatam ID → tracker session. No email/OTP step: the ID is the credential. */
export async function POST(req: Request) {
  if (!isSameOrigin(req)) return problem(403, "FORBIDDEN", "Permintaan tidak diizinkan.");
  try {
    const body = await parseBody(req, schema);
    const auth = await getTrackerAuth();
    const r = await loginWithId({ khatamId: body.khatamId, ipDigest: clientIpDigest(req), authorizedKhatamId: auth?.khatamId ?? null });
    if (r.status === "GRANTED") await issueTrackerSession(r.journeyId, { remember: body.remember === true });
    return json({ status: "AUTHORIZED" });
  } catch (e) {
    return handleError(e);
  }
}
