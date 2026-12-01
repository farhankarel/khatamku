import { formatDateId } from "@/lib/khatam/calculations-format";
import type { PlanResult } from "@/lib/khatam/types";

export const EMAIL_SUBJECT = "Alhamdulillah! Khatam ID kamu sudah siap";

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface KhatamEmailData {
  displayName: string;
  khatamId: string;
  plan: Pick<PlanResult, "startDate" | "targetDate" | "versesPerDay" | "durationDays">;
  homeUrl?: string;
  /** Position text, e.g. "Al-Baqarah 100", or null for "Mulai dari awal". */
  baselineLabel?: string | null;
  initialRemaining?: number;
}

export function renderKhatamEmail(d: KhatamEmailData): { subject: string; html: string; text: string } {
  const start = formatDateId(d.plan.startDate);
  const target = formatDateId(d.plan.targetDate);
  const text = `Assalamu’alaikum, ${d.displayName}.

Alhamdulillah! Perjalanan khatam kamu sudah berhasil dibuat.

Khatam ID kamu
${d.khatamId}

Rencana Khatam
Tanggal mulai: ${start}
Target khatam: ${target}
Target harian: ${d.plan.versesPerDay} ayat/hari
Estimasi selesai: ${d.plan.durationDays} hari

Bacaan awal: ${d.baselineLabel ?? "Mulai dari awal"}
Sisa bacaan saat rencana dibuat: ${(d.initialRemaining ?? 6236).toLocaleString("id-ID")} ayat

Simpan Khatam ID ini. Buka ${d.homeUrl ?? "situs Khatamku"} dan masukkan Khatam ID untuk melanjutkan tracking. Jaga kerahasiaannya: siapa pun yang memiliki Khatam ID ini bisa membuka tracker kamu.

Konsistensi lebih penting daripada banyak di awal.
Sedikit demi sedikit, insyaAllah sampai khatam.

Khatamku
Khatam Qur’an adalah perjalanan, bukan perlombaan.

Jika kamu tidak membuat rencana ini, kamu dapat mengabaikan email ini.
`;

  const row = (label: string, value: string) =>
    `<tr><td style="padding:6px 0;color:#4b5a4f;font-size:14px">${label}</td><td style="padding:6px 0;text-align:right;font-weight:600;color:#17251A;font-size:14px">${escapeHtml(value)}</td></tr>`;

  const html = `<!doctype html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(EMAIL_SUBJECT)}</title></head>
<body style="margin:0;padding:0;background:#f4f7f4;font-family:Figtree,Helvetica,Arial,sans-serif;color:#17251A">
<div style="max-width:480px;margin:0 auto;padding:24px 16px">
<div style="background:#ffffff;border-radius:16px;padding:28px 24px">
<p style="margin:0 0 8px;font-size:16px">Assalamu’alaikum, ${escapeHtml(d.displayName)}.</p>
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3">Alhamdulillah! Perjalanan khatam kamu sudah berhasil dibuat.</h1>
<p style="margin:0 0 6px;font-size:14px;color:#4b5a4f">Khatam ID kamu</p>
<p style="margin:0 0 24px;padding:14px;background:#EDF6EF;border-radius:12px;text-align:center;font-size:22px;font-weight:700;letter-spacing:1px;word-break:break-all;color:#28743A">${escapeHtml(d.khatamId)}</p>
<h2 style="margin:0 0 8px;font-size:16px">Rencana Khatam</h2>
<table role="presentation" width="100%" style="border-collapse:collapse;margin-bottom:20px">
${row("Tanggal mulai", start)}${row("Target khatam", target)}${row("Target harian", `${d.plan.versesPerDay} ayat/hari`)}${row("Estimasi selesai", `${d.plan.durationDays} hari`)}
</table>
<p style="margin:0 0 6px;font-size:14px;line-height:1.5"><strong>Bacaan awal:</strong> ${escapeHtml(d.baselineLabel ?? "Mulai dari awal")}<br><strong>Sisa bacaan saat rencana dibuat:</strong> ${(d.initialRemaining ?? 6236).toLocaleString("id-ID")} ayat</p>
<p style="margin:0 0 16px;font-size:14px;line-height:1.5">Simpan Khatam ID ini. Buka ${d.homeUrl ? `<a href="${escapeHtml(d.homeUrl)}" style="color:#28743A">${escapeHtml(d.homeUrl)}</a>` : "situs Khatamku"} dan masukkan Khatam ID untuk melanjutkan tracking. <strong>Jaga kerahasiaannya:</strong> siapa pun yang memiliki Khatam ID ini bisa membuka tracker kamu.</p>
<p style="margin:0;font-size:14px;line-height:1.5;color:#28743A"><strong>Konsistensi lebih penting daripada banyak di awal.</strong><br>Sedikit demi sedikit, insyaAllah sampai khatam.</p>
</div>
<p style="margin:16px 0 0;text-align:center;font-size:13px;color:#4b5a4f"><strong>Khatamku</strong><br>Khatam Qur’an adalah perjalanan, bukan perlombaan.</p>
<p style="margin:8px 0 0;text-align:center;font-size:12px;color:#6b7a70">Jika kamu tidak membuat rencana ini, kamu dapat mengabaikan email ini.</p>
</div></body></html>`;

  return { subject: EMAIL_SUBJECT, html, text };
}
