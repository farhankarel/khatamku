export interface ApiResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  error: { code: string; message: string; [k: string]: unknown } | null;
}

/** Thin fetch wrapper: same-origin credentials, no caching, never throws on HTTP errors. */
export async function api<T>(path: string, init: RequestInit & { json?: unknown; key?: string } = {}): Promise<ApiResult<T>> {
  const headers: Record<string, string> = { ...(init.headers as Record<string, string> | undefined) };
  let body = init.body;
  if (init.json !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(init.json);
  }
  if (init.key) headers["Idempotency-Key"] = init.key;
  try {
    const res = await fetch(path, { ...init, headers, body, credentials: "same-origin", cache: "no-store" });
    const data = await res.json().catch(() => null);
    return { ok: res.ok, status: res.status, data: res.ok ? (data as T) : null, error: res.ok ? null : (data?.error ?? { code: "ERROR", message: "Terjadi gangguan." }) };
  } catch {
    return { ok: false, status: 0, data: null, error: { code: "NETWORK", message: "Koneksi bermasalah. Periksa jaringan kamu lalu coba lagi." } };
  }
}

export function newKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

const dtf = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
export const formatDateTime = (iso: string) => dtf.format(new Date(iso)).replace(/\./g, ":");
export const fmt = (n: number) => n.toLocaleString("id-ID");
