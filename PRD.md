# Product Requirements Document — Khatamku

**Version:** 1.0 · **Phase:** MVP 01 — Khatam Journey Setup · **Platform:** Responsive web app · **Language:** Bahasa Indonesia · **Status:** Proposed, ready for implementation

## 0. Instructions for Claude Code

Act as a senior full-stack engineer and UI/UX implementer. Build a functional, production-oriented MVP, not a static prototype. Read this entire PRD and inspect all reference files before coding. If the repository already exists, inspect its architecture, dependencies and conventions; preserve working functionality and do not overwrite unrelated files. If it is empty, initialize the recommended stack. Make a short implementation plan, then implement, test and document the application. Do not stop at planning or at frontend mockups. Do not hardcode success, IDs, dates, database results or email delivery. Use real persistence and a real transactional email integration, with clearly labeled test doubles only in automated tests. Never commit secrets or use production email recipients for tests without authorization.

### Design references (source of truth for visuals)

- `references/khatamku-flow.pdf` — page 1, complete mobile onboarding flow, including both planning modes, identity form, Khatam ID explainer and success page.
- `references/landing-mobile.png` — mobile landing page and footer, primary brand reference.
- `references/logo.png` — original transparent green Khatamku logo; use this asset, do not redraw or replace the Arabic mark.

Copy the supplied logo into `public/brand/logo.png`. Use the PDF to understand layout, not as a raster UI. Recreate all controls as accessible HTML components. Use the reference images only as design references, not full-page backgrounds. Where an illustration asset is missing, use a simple original book/calendar/check illustration matching the palette, then document the substitute. Do not copy browser chrome from the screenshots. This PRD governs behavior, math, error states and scope; the PDF governs visual direction. Where they differ, follow the explicit decisions in section 14.

## 1. Product overview

Khatamku adalah web app untuk membantu pengguna merencanakan dan kelak mencatat perjalanan khatam Al-Qur’an dengan target yang sesuai dengan kemampuan masing-masing.

**Brand promise:** “Khatam Qur’an adalah perjalanan, bukan perlombaan.”

**Problem:** Pengguna dapat memiliki niat khatam tetapi belum mengetahui jumlah bacaan harian yang realistis atau kapan akan selesai dengan kebiasaan membaca mereka. Proses perencanaan harus mudah, bersifat personal, dan tidak mengharuskan pengguna membuka identitas asli atau membuat akun.

**Target users (working hypothesis):** pengguna yang ingin khatam pada tanggal tertentu; pengguna yang ingin membangun rutinitas bacaan harian; pengguna yang menginginkan identitas tampilan anonim.

**Product principles:** calm, supportive, private by default, mobile-first, clear calculations, no guilt or competition. Avoid gamification, streak pressure, rankings, aggressive marketing, and claims about spiritual outcomes.

## 2. Goals and non-goals

### Goals
- Pengguna memahami dua pilihan target dan dapat menyelesaikan onboarding tanpa password atau sign-up konvensional.
- Pengguna mendapatkan perhitungan target yang konsisten dan mudah dipahami sebelum mengirim formulir.
- Satu submit yang berhasil membuat satu perjalanan khatam yang tersimpan, dengan Khatam ID unik dan ringkasan rencana.
- Pengguna dapat menerima email transaksional berisi Khatam ID, menyalin ID, dan melihat status pengiriman secara jujur.
- Aplikasi dapat berjalan secara lokal, diuji, dan disiapkan untuk deployment.

### Out of scope (Phase 02+)
Dashboard tracking, update progress, pencatatan ayat/surah/juz, Quran reader, login/recovery untuk dashboard, pengelolaan beberapa perjalanan, reminder, push notification, leaderboard, weekly planning, admin dashboard, pembayaran, CMS, konten Cerita Khatam dan Dibalik Khatam yang belum disediakan. Jangan mengimplementasikan fitur ini sebagai bagian MVP. Tombol “Mulai Tracking” adalah penanda fase berikutnya, bukan dashboard palsu.

### Success measures (proposed, not actual data)
Measure end-to-end create success, onboarding completion rate (identity submit success / unique onboarding starts), provider acceptance rate (accepted emails / created plans), failure reasons, and duplicate submission rate. A release gate is all P0 acceptance tests passing plus one authorized real email received in a test inbox. Do not install third-party analytics or collect user email/ID as analytics properties without explicit approval; aggregate metrics or test results are sufficient for MVP.

## 3. User stories (P0 / Must-have)

1. Sebagai pengguna, saya ingin memilih mode Tanggal Khatam atau Bacaan Harian sehingga saya dapat membuat rencana sesuai kebutuhan.
2. Sebagai pengguna, saya ingin melihat perhitungan target atau estimasi selesai sebelum melanjutkan sehingga saya memahami komitmen bacaan saya.
3. Sebagai pengguna, saya ingin menentukan nama tampilan (termasuk Hamba Allah) dan email aktif sehingga saya bisa memiliki perjalanan khatam tanpa membuat akun.
4. Sebagai pengguna, saya ingin mendapatkan Khatam ID yang unik, tersimpan, dapat disalin, dan dikirimkan ke email sehingga saya dapat menyimpannya untuk digunakan pada fase tracking berikutnya.

## 4. User flow and routes

```mermaid
flowchart TD
  A[Landing /] --> B[Pilih Mode /setup]
  B --> C[Tanggal Khatam /setup/date]
  B --> D[Bacaan Harian /setup/daily]
  C --> E[Hampir Selesai /setup/identity]
  D --> E
  E --> F[Validate and calculate on server]
  F -->|Invalid| E
  F -->|Valid| G[Create journey + email outbox atomically]
  G --> H[Attempt email delivery]
  H --> I[Success /setup/success]
  I --> J[Copy or save Khatam ID]
  I --> K[Return to homepage]
  I -->|Pending or failed| L[Retry email for same journey]
  L --> I
```

| Route | Purpose | Access rules |
|---|---|---|
| `/` | Landing | Public |
| `/setup` | Choose mode | Public, start/resume local setup |
| `/setup/date` | Date-based plan | Mode must be DATE; otherwise redirect `/setup` |
| `/setup/daily` | Daily-verse plan | Mode must be DAILY; otherwise redirect `/setup` |
| `/setup/identity` | Identity and email | Valid plan draft required; otherwise redirect appropriate step |
| `/setup/success` | Persisted result and email status | Requires authorized short-lived creation receipt; no ID/email in URL |

All steps allow going back without losing valid plan input. When switching modes, invalidate the inactive mode and recompute. Refresh preserves only non-sensitive plan draft in sessionStorage; keep email/name in memory before submit. Do not store email, credential tokens, or Khatam ID in localStorage. Clear draft after creation. Direct navigation to protected success without receipt returns to landing/setup safely. Starting a new journey requires explicit action and generates a new request key; repeated submission is not a new journey.

## 5. Detailed screen requirements

### S01 — Landing Page

- Centered original Khatamku logo on charcoal background.
- Hero headline exactly: “Khatam Qur’an adalah perjalanan, bukan perlombaan”, with “adalah perjalanan,” in green.
- CTA “Atur Target Khatam” with right arrow opens `/setup`.
- Oversized cropped green Arabic brand motif below hero, as in reference. Preserve bold negative space on mobile but do not hardcode screenshot height or introduce horizontal scroll. On desktop adapt composition into a spacious hero with typography and cropped decorative motif; no new marketing sections.
- White footer with logo, short description replacing placeholder blablabla: “Khatam Qur’an tracker yang membantu kamu merencanakan perjalanan khatam sesuai kemampuanmu.” (proposed copy). Reference links: Tentang Khatamku, Cerita Khatam, Dibalik Khatam, Kontak Kami; social icons X, Instagram, YouTube; repeated CTA. Only activate links with confirmed content/URLs. Tentang Khatamku may anchor to the footer description; unavailable links render as noninteractive labels with appropriate explanation, not broken routes or guessed handles.

### S02 — Pilih Mode Target Khatam

- Logo, progress “Langkah 1 dari 2”, thin progress bar (50%). Heading “Pilih mode target khatam”.
- Two radio cards in two columns: `Tanggal Khatam` (calendar/book visual, “Saya ingin khatam sebelum tanggal tertentu.”); `Bacaan Harian` (book visual, “Saya sanggup membaca 10 ayat per hari.”). Keep these sample statements date-independent; actual results are dynamic.
- Cards: white surface, dark labels, border/radio indicator; selected card pale green and green border; single selection only; keyboard and touch accessible.
- Initial CTA disabled until a card is selected. Selected DATE: “Lanjut Atur Tanggal”; DAILY: “Lanjut Atur Target Bacaan”.
- No weekly mode for this MVP (only optional note in PDF).

### S03A — Atur Tanggal Khatam

- Progress “Langkah 2 dari 2” (100%). Heading “Atur tanggal khatam”.
- Two fields: “Tanggal Mulai”, “Tanggal Selesai/ Khatam”, with calendar icon. Use accessible date picker in a white mobile bottom sheet/dialog inspired by the PDF, Indonesian locale, month/year navigation, input option and “Pilih” action. Desktop may use popover. Today and selection visually distinct.
- Start date required; no past dates for new journeys. End date required, on or after start. End shortcuts anchored to start: “6 Bulan”, “1 Tahun”, “1,5 Tahun” (6/12/18 calendar months). Disable shortcuts until start selected. If start changes and end becomes invalid, clear end and show hint. Use local calendar dates, not UTC conversion of date-only fields.
- When valid, show pale-green result card: “Durasi khatam” = N hari (optional ± estimate), “Perlu membaca” = X ayat (±Y halaman) / hari. Page equivalent is rough, not a precise reading assignment; hide if not implemented accurately.
- CTA “Mulai Perjalanan Khatam” disabled until valid; on click go to identity; do not create DB row here.

### S03B — Bacaan Harian

- Progress “Langkah 2 dari 2”. Heading “Berapa ayat yang ingin kamu baca setiap hari?”
- Preset pill options: 10, 15, 20, 30, 50 ayat; 15 has a decorative star as in reference (no automatic selection or religious recommendation).
- Divider / “Atau”; accordion “Tentukan ayat sendiri” with numeric input, placeholder “misal: 20”, suffix Ayat. Integer only, range 1–6,236. Opening custom input makes custom the active source; choosing preset clears custom value, and closing unfilled custom leaves no active value. One effective target only.
- Show estimate banner “Kamu akan khatam dalam …” using real duration; optionally second line with projected end date. Daily mode defaults start date to current date in Asia/Jakarta; user sees it in the summary. If day rolls over before submit, recalculate on server and show the saved result.
- CTA “Mulai Perjalanan Khatam” enabled only for valid target; go to identity.

### S04 — Hampir Selesai

- Logo and heading “Hampir Selesai”. Supporting copy “Harap isi data kamu untuk mendapatkan Khatam ID untuk tracker kamu.”
- Dark green identity card, icon shield, title “Identitas kamu”; copy “Tidak perlu membagikan nama asli. Kamu bisa tetap menggunakan Hamba Allah.”
- Toggle “Isi nama sendiri” off by default: read-only display “Hamba Allah”, helper “Diisi otomatis · tidak dapat diedit”. On: editable name field with placeholder “Masukkan nama kamu” and helper “Nama ini akan tampil di tracker kamu.” Optional display name, 1–80 Unicode characters if supplied; trim; blank falls back to Hamba Allah. A pseudonym is allowed. Toggle off discards custom name for submission.
- Required “Email Aktif” with helper “Digunakan untuk mengirimkan Khatam ID” and example placeholder `khatam@email.com`. Validate syntactically, do not claim that syntactic validity proves mailbox ownership. Show email purpose/privacy notice before submission: “Email digunakan untuk mengirim dan membantu memulihkan akses Khatam ID, bukan untuk promosi.” Only implement transactional sending now; future recovery requires verification. Do not add marketing consent or password.
- Info icon opens an explainer sheet “Khatam ID”: explains reference ID for the journey, sample `KH-234-567` explicitly marked **Contoh**, preview of current plan (not fake numbers), dismiss “Mengerti”. No real ID generated here.
- CTA “Lanjutkan”; disabled for invalid email or pending request. On submit: validate on client and server, prevent duplicate submit, save DB record + outbox, attempt email, show persisted result. Loading copy “Menyiapkan perjalanan khatam kamu…”. DB error -> keep inputs and show retry; ambiguous network outcome -> retry same idempotency key. No success state on DB failure.

### S05 — Success: Alhamdulillah!

- Logo, calm completion illustration; title “Alhamdulillah!”, green subtitle “Tracker khatam berhasil dibuat”; copy “Mulai hari ini, setiap bacaan yang kamu catat akan membawamu lebih dekat menuju khatam.” (describes upcoming tracking capability; MVP does not yet record readings).
- ID card: status message derived from server (see section 9), large actual `KH-XXX-XXX`, copy icon with accessible label and toast “Khatam ID berhasil disalin”. Explain “Simpan Khatam ID agar kamu bisa mengakses perjalanan khatam kamu nanti.”
- “Simpan ke Notes”: use native Web Share when available with plain-text ID and plan; user chooses destination (Notes not guaranteed). Fallback copy plain-text summary, show clear feedback, label fallback “Salin untuk disimpan”. No direct integration with Apple Notes promised. Do not include private email in shared payload.
- Identity summary shows saved display name + email only within authorized creation session.
- “Rencana Khatam” card: three summary cells: Target Khatam (date), Target Harian (ayat/hari), Estimasi Selesai (duration). Use DB values for both modes. Add start date in secondary line if necessary for clarity.
- Reassurance: “Konsistensi lebih penting daripada banyak di awal. Sedikit demi sedikit, insyaAllah sampai khatam.”
- Keep “Mulai Tracking” visually represented but disabled with visible note “Fitur tracking akan tersedia pada tahap berikutnya.” Do not send user to a fabricated dashboard. “Kembali ke Beranda” active; returning clears draft but does not delete journey. Do not lose access to retry if email pending: allow user to stay on this screen and copy ID; retry is available while receipt remains valid.

## 6. Brand / design system

Sampled from provided PNG (approximate UI palette; not an official brand guide):

| Token | Value | Usage |
|---|---|---|
| `brand` | `#50A65C` | Logo, green accents, CTA |
| `brand-art` | `#53A55E` | Large motif |
| `brand-highlight` | `#70B479` | Decorative highlights |
| `background` | `#232323` | Main dark canvas |
| `surface-light` | `#EDF6EF` | Selected cards and summary backgrounds |
| `white` | `#FFFFFF` | Footer, fields, light card |
| `text-dark` | `#17251A` | Dark text on light surfaces |
| `brand-action` | `#28743A` | Suggested darker accessible variant where white button text needs contrast |

Use original logo; green and white on charcoal; rounded controls (8–12px); pill inputs; restrained shadows; playful but calm small icons; low-opacity oversized motif in onboarding background. Use a rounded/geometric sans serif (e.g. Plus Jakarta Sans, proposed; exact font not provided). Avoid gradients except subtle card treatment if needed to match success reference; no generic purple/blue UI, excessive glassmorphism, or unrelated new sections. Use CSS tokens not scattered hex codes. Check WCAG AA contrast: preserve brand color for decorative highlights and use accessible text/action variants when needed. Do not place white small text on mid-green without contrast check. Use actual UI, not image buttons.

Mobile layout: design around 360–430 CSS px, test down to 320px; full-width CTA with safe area, content scrolls above sticky bottom action. Desktop: centered onboarding column ~420–480px, appropriate charcoal surrounding space; landing adapts fluidly. Never use fixed screen heights that clip content. Support keyboard navigation, visible focus, semantic landmarks/labels, aria-live for errors/status, dialog focus management, reduced motion, touch targets >=44px where practical, and 200% zoom. No horizontal scroll.

## 7. Business rules and calculation engine

### Assumptions (proposed)

- One new journey plans reading the whole Quran from the beginning. Use 6,236 numbered verses as the configurable convention for MVP; other verse-count conventions exist. No Quran content API needed. Reference mushaf page estimate uses 604 pages only as an approximation; actual pages vary by edition and verse length. Keep constants and convention documented; confirm with product owner before production if a different mushaf/numbering is desired.
- Use Asia/Jakarta for “today”, ISO `YYYY-MM-DD` for date-only storage/API, Indonesian display. Calendar day calculation, inclusive of start and end; no 24-hour milliseconds division. No past start or end before start. Same day allowed, without judgement. No arbitrary religious interpretation.
- All calculated results derive from a single pure shared domain module; server recomputes and does not trust supplied totals, end date in DAILY mode, display name when anonymous, or client-calculated progress. No hardcoded examples in actual output.

### Mode DATE

Inputs: `startDate`, `targetDate`.

```
N = calendarDayDifference(targetDate, startDate) + 1
versesPerDay = ceil(TOTAL_VERSES / N)
lastDayVerses = TOTAL_VERSES - versesPerDay * (ceil(TOTAL_VERSES / versesPerDay) - 1)
```

N is planned duration and `targetDate` is the deadline, not necessarily the actual completion date if reading the rounded-up daily target. For the MVP summary show planned duration N and deadline. If an actual projected finish is shown separately, compute `ceil(TOTAL_VERSES / versesPerDay)` days and distinguish it from deadline. Never imply a negative last-day amount or require reading after 6,236 verses. Optional rough pages per day = `versesPerDay * 604 / 6236`, displayed with sensible rounding (one decimal if <1, otherwise ~whole number; use “<0,1” for tiny nonzero results). Shortcut month arithmetic clamps to final valid day of target month (e.g. Aug 31 + 6 months = last day of February). Limit dates to supported calendar range; suggested 100-year horizon, server and client same.

### Mode DAILY

Inputs: `versesPerDay` (integer, 1..6236); start = today server-side.

```
N = ceil(TOTAL_VERSES / versesPerDay)
targetDate = addCalendarDays(startDate, N - 1)
lastDayVerses = TOTAL_VERSES - versesPerDay * (N - 1)
```

Duration always show exact days; optional approximate months = N / 30.44, rounded to one decimal, localized. If <30 days, omit months; if multiple years, exact days still available. Do not use approximate months to compute dates.

### Test fixtures (not UI constants)

| Scenario | Expected |
|---|---|
| DATE 2027-01-01 through 2027-12-31 | 365 days, 18 ayat/day, deadline Dec 31 |
| DATE start=end | 1 day, 6,236 ayat/day |
| DATE 2028-02-28 through 2028-03-01 | 3 days, 2,079 ayat/day |
| DAILY 10 | 624 days; final reading 6 ayat |
| DAILY 15 | 416 days; final reading 11 ayat |
| DAILY 20 | 312 days; final reading 16 ayat |
| DAILY 30 | 208 days; final reading 26 ayat |
| DAILY 50 | 125 days; final reading 36 ayat |
| DAILY 6236 | 1 day; finish=start |
| Invalid | empty, zero, negative, fraction, >6236, invalid calendar date, end before start rejected |

## 8. Technical architecture

Recommended (not mandated by source design): Next.js App Router + TypeScript strict + Tailwind CSS + customized shadcn/ui + Lucide; Prisma + PostgreSQL (Neon/Supabase or local PostgreSQL), Zod + React Hook Form, date-fns or equivalent calendar-safe utilities, Resend + React Email, Vercel deployment. Choose mutually compatible maintained versions at implementation, use existing lockfile/package manager if applicable, otherwise npm. Use server-side Node runtime for DB/email. No separate Express service necessary. Keep vendor integration behind adapters. Do not expose credentials to client bundles.

Suggested project structure (adapt to repo):

```
src/app/page.tsx
src/app/setup/{page.tsx,date/page.tsx,daily/page.tsx,identity/page.tsx,success/page.tsx}
src/app/api/khatam/route.ts
src/app/api/khatam/receipt/route.ts
src/app/api/khatam/email/retry/route.ts
src/app/api/internal/email/process/route.ts
src/app/api/webhooks/email/route.ts   # if delivery events configured
src/components/brand/
src/components/setup/
src/components/ui/
src/lib/khatam/{constants,calculations,validation,types}.ts
src/lib/server/{db,ids,receipt,rate-limit,email,outbox}.ts
src/emails/khatam-id.tsx
prisma/schema.prisma
prisma/migrations/
public/brand/logo.png
tests/unit/
tests/integration/
tests/e2e/
.env.example
README.md
```

### Data model (logical schema; choose Prisma-compatible types)

`KhatamJourney`

| Field | Type / rule |
|---|---|
| id | UUID primary key, internal only |
| khatamId | string unique, `KH-XXX-XXX` |
| mode | enum DATE / DAILY |
| displayName | string, defaults Hamba Allah |
| isAnonymous | boolean, true for Hamba Allah default path; false for supplied custom name |
| email | string, required, trimmed/normalized for sending; not unique |
| startDate, targetDate | date-only PostgreSQL DATE |
| totalVerses | int, snapshot convention |
| versesPerDay, durationDays | int, positive |
| versesRead | int, default 0; reserved for next phase, no update endpoint |
| status | enum PLANNED / ACTIVE (optional future statuses); new row PLANNED if start in future, otherwise ACTIVE; no progress functionality |
| createdAt, updatedAt | timestamps |

`CreationReceipt`: id UUID, unique digest of high-entropy client request key (idempotency), canonical payload digest, journeyId unique FK, digest of high-entropy receipt token or signed server session binding, expiresAt, createdAt. Receipt expiry 24h proposed; idempotency records survive receipt expiry for at least 7 days (configurable), no replay access without original proof of possession. Do not use public Khatam ID to authorize receipt. Prefer a server-signed/opaque high-entropy HttpOnly cookie with Secure in production and SameSite=Lax; bind request key to same anonymous browser session and payload. Initialize session before submit. Same key + changed payload returns 409; retry same key + same payload + same session returns existing journey. Do not grant receipt to unauthenticated arbitrary callers who supply only an ID or email.

`EmailOutbox`: id UUID, journeyId FK, templateType KHATAM_ID, unique (journeyId, templateType), status PENDING/SENDING/ACCEPTED/DELIVERED/FAILED/BOUNCED, attemptCount, nextAttemptAt, leaseUntil, providerMessageId nullable, lastErrorCode (sanitized), acceptedAt, deliveredAt, timestamps. Outbox row created in same DB transaction as journey and creation receipt. Index status+nextAttemptAt. Unique provider event IDs (separate event table) if webhook implemented. No email body or credentials in logs. Do not duplicate journeys or emails on retries.

Khatam ID generation: cryptographically secure random integer from 000000 to 999999, pad 6 digits, split 3+3 with prefix KH. Enforce unique DB constraint and retry collision with bounded retries; return safe 503 if exhausted. This six-digit namespace is limited to 1M IDs and guessable: never use it as secret or sole access proof. Future scale may require longer IDs; don't silently change reference format now.

## 9. API and email workflow

### POST `/api/khatam`

Requires same-origin creation session, high-entropy idempotency key header and validated body. Example DATE request (illustrative):

```json
{
  "mode": "DATE",
  "startDate": "2027-01-01",
  "targetDate": "2027-12-31",
  "useCustomName": false,
  "email": "test@example.com"
}
```

DAILY request uses `mode: "DAILY"`, `versesPerDay` and no client dates. `displayName` optional when useCustomName=true. Reject unexpected or invalid mode-specific fields. Return 201 for first creation or 200 for authorized idempotent replay with persisted summary and `emailStatus`; do not leak receipt token in JSON/URL. Return 400 validation (field errors), 409 idempotency conflict, 429 rate limit with retry guidance, 503 transient failure. Error copy Indonesian; do not expose stack traces. Never echo raw HTML or secrets.

Example response (illustrative):

```json
{
  "khatamId": "KH-234-567",
  "displayName": "Hamba Allah",
  "plan": {
    "mode": "DATE",
    "startDate": "2027-01-01",
    "targetDate": "2027-12-31",
    "versesPerDay": 18,
    "durationDays": 365
  },
  "emailStatus": "ACCEPTED"
}
```

GET `/api/khatam/receipt`: only current authorized creation session; returns saved journey, display email and email status for success screen; `Cache-Control: no-store`. No public lookup by ID. POST `/api/khatam/email/retry`: same session, same origin, rate limited; retries only same journey's eligible outbox row, no new ID; no send after ACCEPTED/DELIVERED unless a separate approved resend workflow exists. POST `/api/internal/email/process`: authenticated scheduler/worker endpoint, process due rows with bounded concurrency and DB lease/atomic claim. Webhook `/api/webhooks/email` optional when provider configured: validate signatures, dedupe events, map delivery and bounce safely; don't let out-of-order events downgrade DELIVERED to ACCEPTED. No fake delivery.

### Sending procedure

1. Server validates email, plan and session; recomputes plan. Apply durable rate limit (DB or shared store, not process memory alone).
2. Create journey + receipt + email outbox atomically. Commit before invoking provider. If transaction fails, no send and no success.
3. Attempt immediate send via configured provider with timeouts. Use stable provider idempotency key for the outbox within provider-supported window; use atomic claims and reconcile uncertain outcomes, do not blindly retry beyond provider dedupe window. If accepted, record provider message ID and status. If provider unavailable, retain pending or failed status; journey still exists.
4. Scheduled worker processes transient failures (suggested 1, 5, 15 minute delays; max 3 automatic attempts including initial attempt, then explicit retry if appropriate). No retry for invalid destination/permanent bounce; explain support path without inventing email address. Configure worker for hosting plan; do not pretend `setTimeout` or fire-and-forget works after serverless response. If scheduler not deployed, state clearly that only immediate/manual retry runs. No automatic retries after acceptance. Manual retry cooldown >=60s, maximum 3 manual requests per journey/day, same outbox. Rate limits proposed: 5 creates/IP/hour and 3 creates/normalized email/hour, adjusted for abuse/testing. Do not expose whether another user's email already exists.
5. Success UI immediately shows persisted ID, independent of delivery status. While pending, poll receipt with bounded intervals or refresh; never show a false claim.

| Email status | User-facing copy |
|---|---|
| PENDING/SENDING | “Khatam ID berhasil dibuat. Email sedang diproses.” |
| ACCEPTED | “Khatam ID sudah dikirimkan ke email kamu. Cek kotak masuk atau folder spam.” (provider accepted; not confirmation of receipt) |
| DELIVERED | “Email Khatam ID telah diterima oleh server email tujuan. Cek kotak masuk kamu.” |
| FAILED | “Khatam ID berhasil dibuat, tetapi email belum berhasil dikirim. Coba kirim ulang.” |
| BOUNCED | “Email tidak dapat diterima oleh alamat tujuan. Simpan Khatam ID kamu.” (no blind retry) |

### Transactional email template

Subject: `Alhamdulillah! Khatam ID kamu sudah siap`.

From: `Khatamku <verified-sender@your-domain>` (placeholder only; configure real verified domain/address). To: saved normalized email. Provide HTML and plain-text alternatives, no trackers, no external images required for readability, responsive accessible layout. Brand logo optional absolute hosted URL, not a local path. Escape display name. No marketing content, no dashboard link unless real authorized feature exists; optional link to configured homepage only.

```
Assalamu’alaikum, {{displayName}}.

Alhamdulillah! Perjalanan khatam kamu sudah berhasil dibuat.

Khatam ID kamu
{{khatamId}}

Rencana Khatam
Tanggal mulai: {{startDateFormatted}}
Target khatam: {{targetDateFormatted}}
Target harian: {{versesPerDay}} ayat/hari
Estimasi selesai: {{durationDays}} hari

Simpan email dan Khatam ID ini agar kamu dapat menggunakannya saat fitur tracking tersedia.

Konsistensi lebih penting daripada banyak di awal.
Sedikit demi sedikit, insyaAllah sampai khatam.

Khatamku
Khatam Qur’an adalah perjalanan, bukan perlombaan.

Jika kamu tidak membuat rencana ini, kamu dapat mengabaikan email ini.
```

## 10. Privacy, reliability and security

- Anonimitas berarti nama tampilan boleh Hamba Allah, bukan anonimitas penuh: email tetap disimpan untuk tujuan transaksional. Show this distinction in privacy notice. No extra demographics, phone or password. Do not market to email addresses.
- Store minimum data needed, restricted DB access, TLS in production, provider secrets server-only, redact emails/IDs in logs and error reporting. No public list, public record by ID, or public email lookup. No PII in analytics, URL, localStorage or client errors.
- Protect POST routes with same-origin/CSRF controls and durable abuse limits; validate all inputs server-side, parameterize ORM, escape HTML, limit request size. Use high-entropy receipt/session and idempotency tokens with expiry and no-store responses. Receipt authorizes only own creation summary/retry. Future tracking access requires separate verified email or high-entropy credential; public ID is not sufficient. No email verification in current onboarding because source flow does not include it; delivery does not prove user identity.
- No cross-user exposure. Test concurrent requests, guessed IDs, expired receipt, mismatched sessions, tampered payload and webhook signatures where applicable. Configure retention/deletion policy before public launch; do not claim legal compliance or full recovery without implementation.

## 11. Acceptance criteria / Definition of Done

### P0 functional tests
- [ ] Landing matches supplied brand direction and both CTAs open setup.
- [ ] Mode cards are mutually exclusive and CTA disabled initially; correct labels/routes after selection.
- [ ] Both date inputs, date shortcuts, disabled state, inclusive duration, leap day and invalid ranges work.
- [ ] Preset daily values (10/15/20/30/50), custom input, selection clearing and dynamic estimate work.
- [ ] Back and refresh preserve non-sensitive plan data; missing/invalid draft redirects safely.
- [ ] Identity defaults to Hamba Allah; custom optional name works; invalid email cannot submit; explanation sheet only shows sample ID.
- [ ] Server recalculates plan even if browser payload is tampered with; date/timezone tests pass.
- [ ] Submit creates persistent journey and outbox; generated ID matches `^KH-[0-9]{3}-[0-9]{3}$`, collision safely retried.
- [ ] Double-click, retries and concurrent requests with same key result in exactly one journey and one outbox; changed payload conflicts.
- [ ] DB failure does not create a success page or send email; valid draft can retry.
- [ ] Actual email adapter sends correct recipient, unique ID and saved plan; mocked provider success/failure is test-only.
- [ ] Provider failure leaves same journey/ID and honest status; retry does not duplicate journey or send concurrently.
- [ ] Success page reads persisted record, shows name/email/plan/ID, copy feedback and share fallback; no fake tracking route.
- [ ] Reload of success is authorized and accurate; another browser or guessed ID cannot fetch summary/retry; expired receipt fails safely.
- [ ] Mobile 320/360/390/430px, tablet and desktop 1440px; no clipping, overflow or sticky CTA overlap; keyboard and contrast checked.
- [ ] README contains exact setup, migrations, env variables, testing, email sender verification, worker setup and deployment instructions; secrets absent from git.

### Tests and evidence
Use unit tests for calculations and validation (fixtures above), integration tests against test PostgreSQL for persistence, unique IDs/idempotency/outbox/retry, and Playwright (or equivalent) for both full onboarding paths and failure states. Run typecheck, lint, tests and production build. Report actual command results and unresolved failures; do not claim a pass for unrun tests. A real email smoke test is required before production release using verified sender and an explicitly authorized recipient; if no credentials or recipient provided, mark real delivery verification as blocked, not passed. Demonstrate the provider integration and test adapter locally without claiming a real email was sent.

## 12. Environment and deployment

`.env.example` (names proposed; never commit actual values):

```dotenv
DATABASE_URL=
# DIRECT_URL=   # only if chosen database/migration configuration needs it
RESEND_API_KEY=
EMAIL_FROM=
APP_URL=http://localhost:3000
SESSION_SECRET=
CRON_SECRET=
# EMAIL_WEBHOOK_SECRET=
APP_TIMEZONE=Asia/Jakarta
```

Document local setup (dependency install, database provisioning, env file, Prisma migrate/generate, development start), test DB isolation, deployment config, production migrations, sender domain DNS verification, email worker scheduling, secret configuration and smoke test. Provide a local development option that renders/logs only sanitized test email metadata or writes test artifacts, explicitly marked NOT SENT; UI must not claim actual delivery in that mode. No provider credentials or domain access are included in attachments. Use real sender only after domain verification. Do not deploy to production or send to arbitrary recipients without approval.

## 13. Implementation order and handoff

1. Inspect repository and references; set up tokens and components, original logo, mobile layout.
2. Implement landing, choice, both planner branches, pure calculation module, identity and draft navigation.
3. Implement Prisma schema/migrations, validated creation API, unique ID, receipt and idempotency.
4. Implement transactional outbox, email adapter/template, error/status/retry, optional verified webhook and scheduled worker.
5. Implement success page using persisted result, clipboard/share behavior, responsive/accessibility pass.
6. Run and fix tests/build; document actual results and setup; present file tree, implementation summary, setup commands, env requirements, remaining blockers and production checklist. No unfinished mock endpoints masquerading as working functions. Do not extend scope into Phase 02.

## 14. Explicit product decisions / open items

The reference flow is preserved; following are implementation proposals, not source facts:

- Reference date examples contradict duration and ayat totals (e.g. July 2026–July 2027 shown as 230 days; 15 ayat/day shown as about 10 months). Do not replicate incorrect sample results. Use actual calculations (6,236 verse convention) and inclusive date rules.
- PDF mixes “Langkah 1 dari 3” with “Langkah 2 dari 2”; normalize to two planning steps followed by separate identity and success pages. Progress bar 50%/100% tracks planning only.
- Weekly mode is optional in PDF notes and deferred. Daily mode UI uses ayat only, even if original example mentions pages. Start today in daily mode; date mode allows choosing today/future. These are MVP defaults to confirm, not source requirements.
- Six-digit Khatam ID is a public reference, not authentication. Add private creation receipt and defer verified tracking login. Multiple journeys may share the same email; no one-per-email restriction.
- Identity optional custom name with fallback; email required; no OTP or password at this stage. No email correction workflow after creation in MVP; before submit, user may edit it; after bounce, they can copy ID and follow future support/recovery process. Confirm if correction workflow becomes required.
- “Simpan ke Notes” is a native share/copy fallback, not direct Apple Notes integration. “Mulai Tracking” disabled until Phase 02. Footer social/contact/content destinations and actual illustration source assets are not supplied. Do not invent them.
- Palette sampled from PNG, font/desktop layout, stack, provider, rate limits, retry rules, security controls and storage schema are proposed technical decisions. Confirm domain/sender, email delivery events, retention policy, mushaf convention, brand font and real footer URLs before production release. Development can proceed with these documented defaults.
