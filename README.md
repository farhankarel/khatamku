# Khatamku — MVP v2: Journey Setup + Tracker

Responsive web app (Bahasa Indonesia) for planning a Qur’an khatam: choose a mode (target date or daily verses), see the calculation, enter a display name + email, and receive a unique **Khatam ID** that is persisted and emailed. No accounts or passwords. Scope is defined in [`PRD.md`](./PRD.md) (v2.0): resume-from-bookmark setup, passwordless tracker access, manual + voice reading log, history/progress and completion.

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
npm test                     # unit: calculations, Quran metadata/positions, voice parser, tracker math, validation (no DB)
npm run test:integration     # against TEST_DATABASE_URL (default …/khatamku_test); runs migrations first
npm run build
PW_CHROMIUM_PATH=… npm run test:e2e   # needs a build first; starts `next start` on :3100 against the test DB
```

`PW_CHROMIUM_PATH` is only needed when the preinstalled browser doesn’t match the Playwright version (otherwise run `npx playwright install chromium`). The integration tests use a **fake email provider that exists only in tests**.

Covered: PRD fixtures (365 d/18, same-day, leap day, 10/15/20/30/50, 6236), invalid inputs, server recomputation/tamper rejection, atomic journey+receipt+outbox, ID format and collision retry, concurrent same-key requests → exactly one journey and outbox, changed payload / other session → 409, rate limits, receipt authorization/expiry, outbox claim concurrency, automatic retry schedule, manual retry (cooldown, same row, no resend after ACCEPTED), BOUNCED not retryable, webhook signature + dedupe + no downgrade, dev adapter honesty, both UI flows, failure/retry UI, double-submit, overflow at 320/360/390/430/768/1440 px.

## v2 — what changed (PRD 2.0)

**Flow:** Landing (+ Khatam ID entry) → mode → step 2 (date / daily) → **step 3 (new): start from beginning or resume** → identity → success → tracker.

| Area | Where |
|---|---|
| Quran metadata (114 surahs, 6,236 verses), positions, aliases | `src/lib/quran/*` |
| Plan calculation on **remaining** verses; tracker snapshot (today read/remaining, quota, forecast) | `src/lib/khatam/calculations.ts`, `src/lib/khatam/tracker.ts` |
| Voice: Web Speech adapter + deterministic Indonesian parser | `src/lib/voice/*` |
| Sessions, OTP access, progress, logs (server) | `src/lib/server/{tracker-session,access,tracker}.ts`, `src/app/api/tracker/*` |
| Tracker UI | `src/app/tracker/*`, `src/components/tracker/*` |
| Migrations (additive only) | `prisma/migrations/*tracker_v2*`, `*tracker_session_receipt*` |

**Backward compatibility.** Migrations only add columns/tables/an enum value. Existing journeys keep their IDs, emails, outbox rows and receipts and get `baselineVersesRead=0`, `versesRead=0`, `version=0`. `POST /api/khatam` without `startPosition` still works (defaults to `BEGINNING`). Verified against a database that already contained v1 journeys (same rows/IDs afterwards).

**Access model (updated).** Khatam IDs are now **random 60-bit credentials**, `KH-XXXX-XXXX-XXXX` (12 Crockford-base32 characters straight from `crypto.randomBytes`, unbiased, unique-constrained, tested for uniformity/uniqueness). Because they cannot be guessed, **entering a new-format ID opens the tracker directly — no email/OTP step.** Brute force is blocked by a durable limit of 8 wrong IDs per IP per 15 minutes (valid IDs don’t consume it). Treat the ID like a secret: the success page, explainer and email tell users not to share it.

**Legacy IDs.** Existing six-digit IDs (`KH-123-456`, ~20 bits) are never regenerated, but they are far too guessable to authorize anything alone, so they **still require ID + registered email + OTP**. New journeys never get a six-digit ID.

**Other access rules** (unchanged):
* Creating a journey issues a journey-scoped `HttpOnly` tracker session (cookie `kh_ts`, DB-stored digest only) — “Mulai Tracking” works even if the email never arrives.
* Legacy-ID devices: ID + registered email → 6-digit OTP (HMAC-stored, 10 min, ≤5 attempts, single use, bound to the browser session, 60 s resend cooldown, durable rate limits). For legacy IDs the response is identical whether or not the ID/email matched (decoy challenge, no mail sent); the OTP email is sent after the response so latency matches too.
* Landing autofill: the opt-in “Ingat di perangkat ini” stores **only the canonical ID** in `localStorage`; a valid server session can also prefill. Neither authenticates, and neither auto-submits. “Hapus histori perangkat” / “Keluar” revoke the session and clear the hint.

**Logging.** `POST /api/tracker/logs` derives the journey from the session (never from the client), locks the journey row, recomputes everything server-side, and writes the log + new position + version in one transaction. Same key+payload → replay; changed payload → 409; stale `expectedVersion` → 409 with fresh state; same position → `NO_CHANGE`; earlier → 409; jumps > 300 ayat and pre-start entries need explicit confirmation flags. Completion happens exactly at An-Nas 6 (`completedAt` set once). Voice never writes: it only fills the editable fields.

**Voice.** Browser `SpeechRecognition` (`id-ID`, single utterance, 10 s timeout, started only by a click, aborted on unmount). Browsers may send audio to their own speech service; nothing reaches or is stored by Khatamku. Manual input always works. Supported browsers vary (Chrome/Edge/Safari expose it; Firefox generally does not).

### Known deviations / assumptions (v2)

* **OTP secret:** the PRD lists `OTP_HMAC_SECRET`; codes are HMAC’d with `SESSION_SECRET` (domain-separated) to avoid another secret. OTP mail is sent inline (via `after()`), not queued, so no encrypted OTP outbox is needed. Failure to send an OTP is deliberately invisible to the caller (anti-enumeration); users can request a new code.
* **Metadata source:** verse counts were transcribed to match the Tanzil/Hafs convention and are verified by tests (114 consecutive IDs, known per-surah counts, sum 6,236, PRD fixtures). `tanzil.net` was not fetched during build (no network) — re-verify against the official file and confirm its CC-BY attribution before launch. Arabic surah names are omitted (optional in the PRD).
* **Dev OTP:** with `EMAIL_PROVIDER=dev` the OTP is written to `.dev-emails/` (marked NOT SENT) so you can sign in locally. In a production build it is redacted unless the **test-only** `DEV_EMAIL_ALLOW_SECRETS=1` is set (used by the e2e suite).
* “Perkiraan selesai” (forecast) follows the PRD’s planning assumption (quota met each day); it is not a prediction.

### v2 verification status

Run on this branch (see “Tests” for commands): typecheck, lint, 81 unit tests, 41 integration tests (real PostgreSQL), 36 Playwright tests, production build — all passing at the time of writing.

**Not verified / blocked (needs you):**
1. **Real OTP + ID email delivery** to an authorized inbox with a verified sender domain (only the Resend adapter path was smoke-tested earlier with the shared test sender).
2. **Real microphone** on supported devices/browsers. Automated tests inject a fake `SpeechRecognition`; they prove the parser/adapter/fallbacks, **not** real speech recognition accuracy. Test on at least Chrome Android and Safari iOS before release and record the results.
3. Metadata re-verification against the official Tanzil file, retention/deletion policy, real footer URLs (unchanged from v1).

## Motion & component states

Motion is plain CSS (no animation library), uses only `transform`/`opacity`, stays between 120 and 350 ms, and is switched off by `prefers-reduced-motion` (global rule in `src/app/globals.css`).

| Where | What |
|---|---|
| Screen change | `src/app/template.tsx`: 220 ms fade on every navigation |
| Content on load | `.stagger` (children rise in with ≤200 ms offsets) on setup, tracker and landing |
| Progress bars | setup bar fills from the previous step (`.bar-step`); dashboard bar grows in (`.bar-grow`) |
| Selection | `.pop` on radios, preset pills, selected date; mode illustration floats gently when selected |
| Feedback | copy buttons swap to a check; success check/illustration pop; toast slides up; error text rises in; invalid fields shake once |
| Listening | mic button pulses a ring (`.ping-ring`) while recording |

Component states (all controls): **default · hover · focus-visible · pressed (`:active`, scale .97 + darker fill) · selected/checked · filled (text fields) · error (`aria-invalid`) · loading (`Button loading`, spinner, `aria-busy`) · disabled**. Hover effects only apply on devices that support hover. Fields use the shared `.field` / `.field-wrap` classes; buttons get pressed/transition behaviour from the global `button` rule; cards use `.card-press`.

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
