import { findReceiptJourney, summarizeReceipt } from "@/lib/server/journey";
import { json, problem } from "@/lib/server/http";
import { getSessionDigest } from "@/lib/server/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const sessionDigest = await getSessionDigest();
  if (!sessionDigest) return problem(401, "NO_RECEIPT", "Tidak ada sesi pembuatan yang aktif.");
  const journey = await findReceiptJourney(sessionDigest);
  if (!journey) return problem(401, "NO_RECEIPT", "Tidak ada sesi pembuatan yang aktif.");
  return json(summarizeReceipt(journey));
}
