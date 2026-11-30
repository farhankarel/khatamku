import { env } from "@/lib/server/env";
import { json, problem } from "@/lib/server/http";
import { applyEmailEvent, verifySvix } from "@/lib/server/webhook";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const secret = env.webhookSecret;
  if (!secret) return problem(404, "DISABLED", "Not found");
  const body = await req.text();
  if (body.length > 64_000) return problem(413, "TOO_LARGE", "Too large");
  const id = req.headers.get("svix-id") ?? "";
  const ts = req.headers.get("svix-timestamp") ?? "";
  const sig = req.headers.get("svix-signature") ?? "";
  if (!id || !verifySvix(secret, id, ts, body, sig)) return problem(401, "BAD_SIGNATURE", "Invalid signature");
  let evt: { type?: string; data?: { email_id?: string } };
  try {
    evt = JSON.parse(body);
  } catch {
    return problem(400, "BAD_BODY", "Invalid body");
  }
  const result = await applyEmailEvent(id, String(evt.type ?? ""), evt.data?.email_id ?? null);
  return json({ result });
}
