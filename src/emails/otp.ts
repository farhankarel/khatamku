import { escapeHtml } from "./khatam-id";

export const OTP_SUBJECT = "Kode verifikasi Khatamku kamu";
export const OTP_TTL_MINUTES = 10;

export function renderOtpEmail(d: { code: string; displayName?: string }): { subject: string; html: string; text: string } {
  const text = `Assalamu’alaikum${d.displayName ? ", " + d.displayName : ""}.

Kode verifikasi Khatamku kamu:
${d.code}

Kode ini berlaku ${OTP_TTL_MINUTES} menit dan hanya bisa dipakai sekali. Jangan bagikan kode ini kepada siapa pun.

Jika kamu tidak meminta kode ini, kamu dapat mengabaikan email ini.

Khatamku
Khatam Qur’an adalah perjalanan, bukan perlombaan.
`;
  const html = `<!doctype html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(OTP_SUBJECT)}</title></head>
<body style="margin:0;padding:0;background:#f4f7f4;font-family:Figtree,Helvetica,Arial,sans-serif;color:#17251A">
<div style="max-width:480px;margin:0 auto;padding:24px 16px"><div style="background:#fff;border-radius:16px;padding:28px 24px">
<p style="margin:0 0 8px;font-size:16px">Assalamu’alaikum${d.displayName ? ", " + escapeHtml(d.displayName) : ""}.</p>
<p style="margin:0 0 12px;font-size:14px;color:#4b5a4f">Kode verifikasi Khatamku kamu</p>
<p style="margin:0 0 20px;padding:14px;background:#EDF6EF;border-radius:12px;text-align:center;font-size:32px;font-weight:700;letter-spacing:6px;color:#28743A">${escapeHtml(d.code)}</p>
<p style="margin:0;font-size:14px;line-height:1.5">Kode berlaku ${OTP_TTL_MINUTES} menit dan hanya bisa dipakai sekali. Jangan bagikan kode ini kepada siapa pun.</p>
</div><p style="margin:16px 0 0;text-align:center;font-size:12px;color:#6b7a70">Jika kamu tidak meminta kode ini, kamu dapat mengabaikan email ini.</p></div></body></html>`;
  return { subject: OTP_SUBJECT, html, text };
}
