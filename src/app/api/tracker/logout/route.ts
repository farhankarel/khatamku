import { isSameOrigin, json, problem } from "@/lib/server/http";
import { revokeTrackerSession } from "@/lib/server/tracker-session";

export const runtime = "nodejs";

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return problem(403, "FORBIDDEN", "Permintaan tidak diizinkan.");
  await revokeTrackerSession();
  return json({ ok: true });
}
