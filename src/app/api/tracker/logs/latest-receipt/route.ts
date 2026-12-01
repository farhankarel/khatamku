import { handleError, requireAuth } from "@/lib/server/api-helpers";
import { json, problem } from "@/lib/server/http";
import { latestReceipt } from "@/lib/server/tracker";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const auth = await requireAuth();
    const r = await latestReceipt(auth);
    return r ? json(r) : problem(404, "NO_RECEIPT", "Belum ada bacaan yang baru dicatat.");
  } catch (e) {
    return handleError(e);
  }
}
