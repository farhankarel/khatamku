import { z } from "zod";
import { ApiError } from "./journey";
import { problem, readJson } from "./http";
import { getTrackerAuth, type TrackerAuth } from "./tracker-session";

export function handleError(e: unknown) {
  if (e instanceof ApiError) {
    const headers: Record<string, string> = {};
    if (e.status === 429) headers["Retry-After"] = String(e.extra.retryAfterSeconds ?? 60);
    return problem(e.status, e.code, e.message, e.extra, headers);
  }
  console.error("tracker api error", (e as Error)?.name);
  return problem(503, "TRANSIENT", "Terjadi gangguan pada server. Silakan coba lagi.");
}

export async function parseBody<S extends z.ZodType>(req: Request, schema: S): Promise<z.output<S>> {
  let raw: unknown;
  try {
    raw = await readJson(req);
  } catch {
    throw new ApiError(400, "BAD_BODY", "Permintaan tidak valid.");
  }
  const r = schema.safeParse(raw);
  if (!r.success) {
    const fields: Record<string, string> = {};
    for (const issue of r.error.issues) fields[String(issue.path[0] ?? "_")] ??= issue.message;
    throw new ApiError(400, "VALIDATION", "Data belum valid. Periksa kembali isian kamu.", { fields });
  }
  return r.data;
}

export async function requireAuth(): Promise<TrackerAuth> {
  const auth = await getTrackerAuth();
  if (!auth) throw new ApiError(401, "UNAUTHORIZED", "Sesi tidak ditemukan atau sudah berakhir. Masuk kembali.");
  return auth;
}
