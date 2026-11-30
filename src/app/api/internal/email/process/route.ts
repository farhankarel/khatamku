import { env } from "@/lib/server/env";
import { safeEqual } from "@/lib/server/crypto";
import { json, problem } from "@/lib/server/http";
import { processDue } from "@/lib/server/outbox";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handle(req: Request) {
  const secret = env.cronSecret;
  const auth = req.headers.get("authorization") ?? "";
  if (!secret || !safeEqual(auth, `Bearer ${secret}`)) return problem(401, "UNAUTHORIZED", "Unauthorized");
  const processed = await processDue();
  return json({ processed });
}

// Vercel Cron issues GET; other schedulers may POST.
export const GET = handle;
export const POST = handle;
