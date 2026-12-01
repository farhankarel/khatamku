import { json } from "@/lib/server/http";
import { getTrackerAuth } from "@/lib/server/tracker-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Never returns tokens; only the canonical ID (public reference) so the landing page can autofill. */
export async function GET() {
  const auth = await getTrackerAuth();
  return json(auth ? { authorized: true, khatamId: auth.khatamId } : { authorized: false });
}
