# Khatamku — MVP 01: Khatam Journey Setup

Responsive web app (Bahasa Indonesia) for planning a Qur’an khatam: choose a mode (target date or daily verses), see the calculation, enter a display name + email, and receive a unique **Khatam ID** that is persisted and emailed. No accounts or passwords. Scope is defined in [`PRD.md`](./PRD.md); Phase 02 (tracking, dashboard, login) is intentionally **not** built.

Stack: Next.js 16 (App Router) · TypeScript strict · Tailwind CSS 4 · Prisma 6 + PostgreSQL · Zod · Resend (transactional email) · Vitest · Playwright. Font: **Figtree** (self-hosted via `@fontsource-variable/figtree`).

## Local setup

Requirements: Node 20+, PostgreSQL 14+.

```bash
npm install                      # also runs `prisma generate`
cp .env.example .env             # then fill in values (see below)
createdb khatamku && createdb khatamku_test   # or any DBs you point the URLs at
npx prisma migrate dev           # applies prisma/migrations to DATABASE_URL
npm run dev                      # http://localhost:3000
```

### Environment variables (`.env.example`)

| Name | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string (required). `DIRECT_URL` only if your host needs a separate migration URL. |
| `SESSION_SECRET` | Long random string; signs the anonymous creation-session cookie and HMACs rate-limit keys (required). `openssl rand -base64 32` |
| `CRON_SECRET` | Bearer secret for `/api/internal/email/process` (the email worker). |
| `EMAIL_PROVIDER` | `resend` or `dev`. Default: `resend` if `RESEND_API_KEY` is set, else `dev`. |
| `RESEND_API_KEY`, `EMAIL_FROM` | Real delivery. `EMAIL_FROM` must be on a verified domain, e.g. `Khatamku <noreply@your-domain>`. |
| `EMAIL_WEBHOOK_SECRET` | Optional Resend webhook signing secret (`whsec_…`) to record DELIVERED/BOUNCED. |
| `APP_URL` | Public origin (used as homepage link in email). |
| `APP_TIMEZONE` | Documented as `Asia/Jakarta`; the value is fixed in `src/lib/khatam/constants.ts`. |

Secrets are server-only and never exposed to the client bundle. `.env*` is git-ignored.

### Email modes

* **`dev` adapter** — writes a sanitized artifact to `.dev-emails/*.txt` marked `NOT SENT`. The success page says so explicitly and **never claims delivery** in this mode.
* **`resend` adapter** — real sending with a stable provider idempotency key per outbox row.

## Tests

```bash
npm run typecheck
npm run lint
npm test                     # unit: calculation fixtures, validation, dates (no DB)
npm run test:integration     # against TEST_DATABASE_URL (default …/khatamku_test); runs migrations first
npm run build
PW_CHROMIUM_PATH=… npm run test:e2e   # needs a build first; starts `next start` on :3100 against the test DB
```

`PW_CHROMIUM_PATH` is only needed when the preinstalled browser doesn’t match the Playwright version (otherwise run `npx playwright install chromium`). The integration tests use a **fake email provider that exists only in tests**.

Covered: PRD fixtures (365 d/18, same-day, leap day, 10/15/20/30/50, 6236), invalid inputs, server recomputation/tamper rejection, atomic journey+receipt+outbox, ID format and collision retry, concurrent same-key requests → exactly one journey and outbox, changed payload / other session → 409, rate limits, receipt authorization/expiry, outbox claim concurrency, automatic retry schedule, manual retry (cooldown, same row, no resend after ACCEPTED), BOUNCED not retryable, webhook signature + dedupe + no downgrade, dev adapter honesty, both UI flows, failure/retry UI, double-submit, overflow at 320/360/390/430/768/1440 px.

## Architecture notes

* `src/lib/khatam/*` — pure shared domain module (constants, calendar-safe dates in Asia/Jakarta, calculation engine, Zod validation). The server recomputes everything; client totals are never trusted.
* `POST /api/khatam` — requires same-origin, the HttpOnly signed session cookie (`POST /api/khatam/session` initialises it) and an `Idempotency-Key`. A Postgres advisory lock on the key serialises duplicates so they become replays and don’t consume rate-limit budget. Journey + `CreationReceipt` + `EmailOutbox` are created in one transaction; the email is attempted after commit.
* `GET /api/khatam/receipt` / `POST /api/khatam/email/retry` — authorised only by the creating session (receipt valid 24 h). No lookup by Khatam ID or email. `Cache-Control: no-store`.
* Khatam ID: `crypto.randomInt`, `KH-XXX-XXX`, unique constraint, bounded collision retry. It is a **public reference, not a credential**.
* Rate limits (durable, in PostgreSQL): 5 creations/IP/h, 3/normalized email/h, manual email retry 60 s cooldown and 3/journey/day.
* Verse convention: 6,236 verses; page estimate uses 604 pages and is shown only as a rough “±” figure.

## Email worker (scheduled retries)

Transient failures are retried automatically at +1, +5 and +15 minutes (max 3 attempts incl. the first), then the status becomes `FAILED` and the user can retry manually. **Something must call the worker** — nothing runs after a serverless response ends:

```bash
curl -X POST https://YOUR_APP/api/internal/email/process -H "Authorization: Bearer $CRON_SECRET"
```

Schedule that every 1–5 minutes (Vercel Cron on a plan that allows it, GitHub Actions, cron-job.org, …). Vercel Cron sends `GET` with `Authorization: Bearer $CRON_SECRET` when `CRON_SECRET` is set. **If no scheduler is deployed, only the immediate attempt and manual retry run** — documented limitation.

## Email sender verification and webhooks

1. Create a Resend account and API key → `RESEND_API_KEY`.
2. Add your domain in Resend and publish the DNS records (SPF, DKIM, optional DMARC); wait until verified.
3. Set `EMAIL_FROM="Khatamku <noreply@your-domain>"`.
4. Optional: add a webhook to `https://YOUR_APP/api/webhooks/email` for `email.delivered` / `email.bounced`, and set `EMAIL_WEBHOOK_SECRET`. Signatures are verified and events deduplicated; DELIVERED/BOUNCED are never downgraded.
5. **Smoke test before release:** with a verified sender and an *explicitly authorised* test recipient, create a journey and confirm the email arrives. This has **not** been done (no credentials/recipient were provided) — real delivery is **blocked/unverified**.

## Deployment (e.g. Vercel + Neon/Supabase)

1. Provision PostgreSQL; set `DATABASE_URL` (+ `DIRECT_URL` if needed).
2. Set all env vars in the host (production: `SESSION_SECRET`, `CRON_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM`, `APP_URL`, `EMAIL_PROVIDER=resend`).
3. Run migrations against production: `npx prisma migrate deploy` (CI or release step).
4. Build: `npm run build` (runs `prisma generate`). Node runtime is used for DB/email routes.
5. Schedule the worker (above), configure the webhook if desired, run the smoke test.
6. Before public launch confirm: sender domain, retention/deletion policy, mushaf/verse convention, real footer URLs/social handles.

## Deviations / substitutions (documented per PRD)

* **Font:** Figtree (requested by the product owner), replacing the PRD’s suggested Plus Jakarta Sans.
* **Logo:** original `public/brand/logo.png` used unchanged. Because it is only 192×150 px, the large cropped landing motif is a decorative CSS rendering of “خاتم” in Baloo Bhaijaan 2 (aria-hidden), not an enlarged raster of the logo.
* **Illustrations:** the 3D renders in the PDF weren’t supplied; simple original SVG calendar/book/check illustrations in the brand palette are used (`src/components/setup/Illustrations.tsx`).
* **Buttons** use `brand-action` `#28743A` (PRD §6 suggested variant) instead of `#50A65C` so white text meets WCAG AA.
* **Email template** is a typed HTML/text builder (`src/emails/khatam-id.ts`) rather than React Email, to avoid an extra dependency; content follows PRD §9 exactly and escapes the display name.
* Footer: only “Tentang Khatamku” (anchor) is active. Cerita Khatam, Dibalik Khatam, Kontak Kami and the X/Instagram/YouTube icons are non-interactive “segera hadir” placeholders — no URLs were supplied.
* “Simpan ke Notes” uses the Web Share API when available, otherwise “Salin untuk disimpan” (plain-text summary without email).

---

## Panduan deploy ke Vercel (untuk pemula)

Proyek sudah siap deploy: `vercel.json` (region Singapura + jadwal worker email) dan skrip `vercel-build` (menjalankan migrasi database otomatis lalu build).

**Langkah 1 — Buat database (gratis).** Di Vercel: **Storage → Create Database → Neon (Postgres)**. Hubungkan ke proyek; Vercel mengisi `DATABASE_URL` otomatis.

**Langkah 2 — Import proyek.** vercel.com → **Add New → Project** → pilih repo `khatamku` → branch deploy kamu. Framework terdeteksi otomatis (Next.js).

**Langkah 3 — Isi Environment Variables** (Project → Settings → Environment Variables):

| Nama | Isi |
|---|---|
| `SESSION_SECRET` | string acak panjang (`openssl rand -base64 32`) |
| `CRON_SECRET` | string acak lain (`openssl rand -base64 24`) |
| `EMAIL_PROVIDER` | `resend` |
| `RESEND_API_KEY` | API key Resend (khusus *Sending access*) |
| `EMAIL_FROM` | `Khatamku <noreply@domain-kamu>` (domain harus terverifikasi di Resend) |
| `APP_URL` | alamat situs, mis. `https://khatamku.vercel.app` |

`DATABASE_URL` sudah diisi oleh integrasi Neon. Jangan memakai nilai contoh dari chat atau dokumen; buat nilai baru.

**Langkah 4 — Deploy.** Klik **Deploy**. Build otomatis membuat tabel di database.

**Langkah 5 — Cek.** Buka situs, buat satu perjalanan dengan email kamu sendiri, lalu cek inbox/spam.

**Catatan:**
* Paket gratis (Hobby) Vercel hanya mengizinkan cron **1x sehari** — jadwal di `vercel.json` (`0 3 * * *`) disetel untuk itu. Pengiriman email tetap dicoba langsung saat submit; cron hanya jaring pengaman untuk email yang tertunda. Untuk retry tiap beberapa menit, pakai paket Pro atau scheduler eksternal (lihat bagian *Email worker*).
* Domain pengirim: tambahkan di Resend → **Domains**, pasang record DNS yang diminta, tunggu *Verified*. Tanpa itu, email hanya bisa dikirim ke pemilik akun Resend.
* Koneksi database memakai URL Neon; jika build gagal di langkah migrasi, tambahkan `DATABASE_URL_UNPOOLED` (URL *direct* dari Neon) — skrip build otomatis memakainya untuk migrasi.
* Belum diuji di Vercel sungguhan (tidak ada akses dari lingkungan pengembangan); build dan migrasi sudah diuji lokal.
