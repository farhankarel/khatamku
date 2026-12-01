import { handleError, requireAuth } from "@/lib/server/api-helpers";
import { json } from "@/lib/server/http";
import { getProgress } from "@/lib/server/tracker";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const auth = await requireAuth();
    return json(await getProgress(auth.journeyId));
  } catch (e) {
    return handleError(e);
  }
}
