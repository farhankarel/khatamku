import { ensureSession } from "@/lib/server/session";
import { isSameOrigin, json, problem } from "@/lib/server/http";

export const runtime = "nodejs";

/** Initialises the anonymous creation session (HttpOnly cookie). Returns no secrets. */
export async function POST(req: Request) {
  if (!isSameOrigin(req)) return problem(403, "FORBIDDEN", "Permintaan tidak diizinkan.");
  await ensureSession();
  return json({ ok: true });
}
