# Product Requirements Document — Khatamku

**Version:** 2.0 · **Phase:** MVP — End-to-End Quran Journey Tracker · **Platform:** Responsive web app · **Language:** Bahasa Indonesia · **Status:** Proposed, ready for implementation

## 0. Instructions for Claude Code

**Upgrade instruction (v2.0):** This document supersedes v1.0. Preserve working onboarding, email, and branding; extend the existing repository rather than rebuild. Implement additive DB migrations and backward-compatible creation requests. The new scope includes resume-from-bookmark setup, tracker access, manual and voice logging, progress/history, and completion. The voice feature is speech-to-form, not Quran recitation recognition. Treat this PRD as the only functional source of truth; older references still define styling and unchanged screens.

Act as a senior full-stack engineer and UI/UX implementer. Build a functional, production-oriented MVP, not a static prototype. Read this entire PRD and inspect all reference files before coding. If the repository already exists, inspect its architecture, dependencies and conventions; preserve working functionality and do not overwrite unrelated files. If it is empty, initialize the recommended stack. Make a short implementation plan, then implement, test and document the application. Do not stop at planning or at frontend mockups. Do not hardcode success, IDs, dates, database results or email delivery. Use real persistence and a real transactional email integration, with clearly labeled test doubles only in automated tests. Never commit secrets or use production email recipients for tests without authorization.

### Design references (source of truth for visuals)

- `references/khatamku-flow.pdf` — page 1, complete mobile onboarding flow, including both planning modes, identity form, Khatam ID explainer and success page.
- `references/landing-mobile.png` — mobile landing page and footer, primary brand reference.
- `references/update-landing-resume.png` — approved concept for landing ID entry and step 3 resume; example numbers/dates are illustrative.
- `references/landing-original.png` and `references/date-step-original.png` — additional original mobile references.
- `references/logo.png` — original transparent green Khatamku logo; use this asset, do not redraw or replace the Arabic mark.

Copy the supplied logo into `public/brand/logo.png`. Use the PDF to understand layout, not as a raster UI. Recreate all controls as accessible HTML components. Use the reference images only as design references, not full-page backgrounds. Where an illustration asset is missing, use a simple original book/calendar/check illustration matching the palette, then document the substitute. Do not copy browser chrome from the screenshots. This PRD governs behavior, math, error states and scope; the PDF governs visual direction. Where they differ, follow the explicit decisions in section 14.

## 1. Product overview

Khatamku adalah web app untuk membantu pengguna merencanakan dan mencatat perjalanan khatam Al-Qur’an dengan target yang sesuai dengan kemampuan masing-masing.

**Brand promise:** “Khatam Qur’an adalah perjalanan, bukan perlombaan.”

**Problem:** Pengguna dapat memiliki niat khatam tetapi belum mengetahui jumlah bacaan harian yang realistis atau kapan akan selesai dengan kebiasaan membaca mereka. Proses perencanaan harus mudah, bersifat personal, dan tidak mengharuskan pengguna membuka identitas asli atau membuat akun.

**Target users (working hypothesis):** pengguna yang ingin khatam pada tanggal tertentu; pengguna yang ingin membangun rutinitas bacaan harian; pengguna yang menginginkan identitas tampilan anonim.

**Product principles:** calm, supportive, private by default, mobile-first, clear calculations, no guilt or competition. Avoid gamification, streak pressure, rankings, aggressive marketing, and claims about spiritual outcomes.

## 2. Goals and non-goals

### Goals
- Membuat rencana khatam dalam tiga langkah perencanaan, identitas dan sukses, baik dari awal maupun posisi bacaan yang sudah selesai.
- Menghitung target berdasarkan sisa ayat, menyimpan perjalanan, membuat Khatam ID unik, dan mengirim email transaksional.
- Pengguna lama dapat membuka tracker dengan Khatam ID; perangkat yang dipercaya dapat mengisi ID otomatis dan masuk tanpa langkah tambahan. Perangkat baru memakai verifikasi email passwordless.
- Pengguna mencatat posisi ayat terakhir secara manual atau voice command, mengonfirmasi hasil, dan melihat keberhasilan, histori, progres dan estimasi terbaru dari database.
- Menandai khatam ketika mencapai akhir Al-Qur’an, tanpa kompetisi atau tekanan.

### Non-goals
Quran reader / teks atau audio ayat, deteksi bacaan tilawah, penilaian tajwid, pengenalan suara terus-menerus, logging rentang bacaan tidak berurutan, weekly planning, edit/hapus histori oleh pengguna, reminder, push notification, leaderboard, pembayaran, CMS, admin, dan pengelolaan beberapa perjalanan dalam dashboard gabungan. Satu ID mewakili satu perjalanan. Pengguna boleh membuat perjalanan lain dengan ID baru.

### Success measures (proposed)
Onboarding completion, create success, email acceptance, tracker access success, log success, voice-to-valid-form rate (on supported browsers), duplicate/rejected updates, and completion count. Aggregate only; no PII/audio/transcripts in analytics. Release requires all P0 tests, authorized real email/OTP smoke test and microphone test on supported devices; report unsupported/blocked environments honestly.

## 3. User stories (P0 / Must-have)

1. Sebagai pengguna baru, saya ingin memilih target tanggal atau bacaan harian dan memasukkan posisi terakhir jika sudah membaca, agar rencana dihitung dari sisa bacaan.
2. Sebagai pengguna, saya ingin menggunakan nama opsional/Hamba Allah dan email untuk menerima Khatam ID yang tersimpan, sehingga dapat kembali ke perjalanan saya.
3. Sebagai pengguna lama, saya ingin memasukkan Khatam ID (terisi otomatis bila ada histori) dan masuk ke tracker secara aman, agar melihat progres dan target terbaru.
4. Sebagai pengguna tracker, saya ingin menyimpan posisi bacaan terakhir secara manual atau dengan perintah suara, mengonfirmasi hasil, dan melihat progres, histori serta estimasi khatam yang diperbarui.

Acceptance criteria terperinci di section 11.

## 4. User flow and routes

```mermaid
flowchart TD
  A[Landing] --> B[Setup: pilih mode]
  B --> C[Step 2: tanggal]
  B --> D[Step 2: bacaan harian]
  C --> E[Step 3: mulai awal atau lanjut bacaan]
  D --> E
  E --> F[Identitas dan email]
  F --> G[Create journey + receipt + outbox]
  G --> H[Success dan status email]
  H -->|Mulai Tracking| T[Dashboard tracker]
  A --> I[Masukkan Khatam ID / autofill]
  I --> J{Sesi sah untuk ID ini?}
  J -->|Ya| T
  J -->|Tidak| K[Verifikasi email OTP]
  K -->|Valid| T
  K -->|Gagal| K
  T --> L[Catat bacaan]
  L --> M[Manual surat dan ayat]
  L --> N[Voice command]
  N --> M
  M --> O[Preview dan konfirmasi]
  O --> P[Transaksi simpan log + update posisi]
  P -->|Gagal| O
  P -->|Berhasil| Q[Success: bacaan tercatat]
  Q --> T
  T -->|Selesai 6236 ayat| R[Alhamdulillah, khatam]
```

| Route | Purpose | Access rules |
|---|---|---|
| `/` | Landing + ID entry | Public |
| `/setup` | Mode | Public |
| `/setup/date`, `/setup/daily` | Step 2 | Valid selected mode |
| `/setup/resume` | Step 3 | Valid base plan |
| `/setup/identity` | Name/email | Valid base plan + explicit resume choice |
| `/setup/success` | Persisted result / email retry | Authorized creation receipt |
| `/tracker/access` | Passwordless verification | Opaque short-lived challenge; no ID/email in URL |
| `/tracker` | Dashboard and history | Authorized journey session |
| `/tracker/log` | Manual/voice input + preview | Authorized active journey |
| `/tracker/log/success` | Saved log confirmation | Authorized journey + server-side latest log receipt |

Use route guards and no-store for private pages. Back/refresh preserve non-sensitive setup draft in sessionStorage, including resume choice; clear on creation. Name/email in memory before submit. Switching mode invalidates inactive base plan; retain a valid resume choice and recalculate. No IDs/tokens in URLs. Explicit logout/forget-device clears remembered ID and access. Access to tracker must never depend on email delivery success on the device that created the journey.

## 5. Detailed screen requirements

### S01 — Landing Page

- Centered original Khatamku logo on charcoal background.
- Hero headline exactly: “Khatam Qur’an adalah perjalanan, bukan perlombaan”, with “adalah perjalanan,” in green.
- CTA “Atur Target Khatam” with right arrow opens `/setup`.
- Below the primary CTA, add a divider and “Sudah punya Khatam ID?”, text input placeholder `KH-000-000`, outlined green CTA “Masuk ke Tracker”, and helper “Lanjutkan perjalanan khatam kamu.” Use the new mockup as visual reference. Primary setup CTA remains first. Normalize lowercase, spaces and pasted six digits into canonical ID; reject invalid format. When remembered device history exists, prefill the most recent ID; always editable, never auto-submit. Opt-in “Ingat di perangkat ini” defaults off; a trusted session may prefill without local storage. Provide “Hapus histori perangkat” / logout. No email/name in history. Invalid or unknown IDs must not expose other journeys. See section 9 for verification.
- Oversized cropped green Arabic brand motif below hero, as in reference. Preserve bold negative space on mobile but do not hardcode screenshot height or introduce horizontal scroll. On desktop adapt composition into a spacious hero with typography and cropped decorative motif; no new marketing sections.
- White footer with logo, short description replacing placeholder blablabla: “Khatam Qur’an tracker yang membantu kamu merencanakan perjalanan khatam sesuai kemampuanmu.” (proposed copy). Reference links: Tentang Khatamku, Cerita Khatam, Dibalik Khatam, Kontak Kami; social icons X, Instagram, YouTube; repeated CTA. Only activate links with confirmed content/URLs. Tentang Khatamku may anchor to the footer description; unavailable links render as noninteractive labels with appropriate explanation, not broken routes or guessed handles.

### S02 — Pilih Mode Target Khatam

- Logo, progress “Langkah 1 dari 3”, thin progress bar (33%). Heading “Pilih mode target khatam”.
- Two radio cards in two columns: `Tanggal Khatam` (calendar/book visual, “Saya ingin khatam sebelum tanggal tertentu.”); `Bacaan Harian` (book visual, “Saya sanggup membaca 10 ayat per hari.”). Keep these sample statements date-independent; actual results are dynamic.
- Cards: white surface, dark labels, border/radio indicator; selected card pale green and green border; single selection only; keyboard and touch accessible.
- Initial CTA disabled until a card is selected. Selected DATE: “Lanjut Atur Tanggal”; DAILY: “Lanjut Atur Target Bacaan”.
- No weekly mode for this MVP (only optional note in PDF).

### S03A — Atur Tanggal Khatam

- Progress “Langkah 2 dari 3” (67%). Heading “Atur tanggal khatam”.
- Two fields: “Tanggal Mulai”, “Tanggal Selesai/ Khatam”, with calendar icon. Use accessible date picker in a white mobile bottom sheet/dialog inspired by the PDF, Indonesian locale, month/year navigation, input option and “Pilih” action. Desktop may use popover. Today and selection visually distinct.
- Start date required; no past dates for new journeys. End date required, on or after start. End shortcuts anchored to start: “6 Bulan”, “1 Tahun”, “1,5 Tahun” (6/12/18 calendar months). Disable shortcuts until start selected. If start changes and end becomes invalid, clear end and show hint. Use local calendar dates, not UTC conversion of date-only fields.
- When valid, show pale-green result card: “Durasi khatam” = N hari (optional ± estimate), “Perlu membaca” = X ayat (±Y halaman) / hari. Page equivalent is rough, not a precise reading assignment; hide if not implemented accurately.
- CTA “Lanjutkan” disabled until valid; on click go to `/setup/resume`; do not create DB row here.

### S03B — Bacaan Harian

- Progress “Langkah 2 dari 3”. Heading “Berapa ayat yang ingin kamu baca setiap hari?”
- Preset pill options: 10, 15, 20, 30, 50 ayat; 15 has a decorative star as in reference (no automatic selection or religious recommendation).
- Divider / “Atau”; accordion “Tentukan ayat sendiri” with numeric input, placeholder “misal: 20”, suffix Ayat. Integer only, range 1–6,236. Opening custom input makes custom the active source; choosing preset clears custom value, and closing unfilled custom leaves no active value. One effective target only.
- Show estimate banner “Kamu akan khatam dalam …” using real duration; optionally second line with projected end date. Daily mode defaults start date to current date in Asia/Jakarta; user sees it in the summary. If day rolls over before submit, recalculate on server and show the saved result.
- CTA “Lanjutkan” enabled only for valid target; go to `/setup/resume`.

### S03C — Lanjutkan bacaan terakhir? (NEW)

- Logo, back arrow, “Langkah 3 dari 3” and full progress bar. Heading “Lanjutkan bacaan terakhir?”; copy “Jika sudah membaca Al-Qur’an, kamu bisa melanjutkan dari ayat terakhir.” Two radio cards: “Mulai dari awal” (default) / “Lanjutkan bacaan”.
- Start from beginning: no input, baseline=0, show full plan. Resume: searchable surat combobox (all 114, Indonesian names, number, optional Arabic name) and integer ayat field/selector with dynamic hint `Ayat 1–{verseCount}`. Changing surat clears ayat. Explain “Masukkan ayat terakhir yang sudah selesai dibaca, bukan ayat berikutnya.” Explain that all preceding verses count as read; user confirms continuous reading from Al-Fatihah. No inferred reading beyond this assumption.
- After valid selection, automatically compute read count, remaining verses, next unread position, daily target, remaining duration, target date. Pale-green summary “Rencana khatam diperbarui”. DATE: fixed deadline, target/day decreases or stays same. DAILY: fixed daily quota, completion date gets earlier or stays same. Show exact duration and percentage, and optionally original target for comparison. Invalid/incomplete input: disable CTA; do not retain stale calculation as valid.
- If final verse An-Nas 6 is selected during setup, show “Bacaan ini sudah selesai. Untuk perjalanan baru, pilih mulai dari awal atau ubah posisi terakhir.” Do not create a zero-duration journey. Final verse is valid for a tracker update.
- CTA “Lanjutkan” goes to identity. No DB write until identity submit. Recalculate on server at creation; persist baseline and resume metadata; do not create a duplicate daily log for historical baseline.

### S04 — Hampir Selesai

- Logo and heading “Hampir Selesai”. Supporting copy “Harap isi data kamu untuk mendapatkan Khatam ID untuk tracker kamu.”
- Dark green identity card, icon shield, title “Identitas kamu”; copy “Tidak perlu membagikan nama asli. Kamu bisa tetap menggunakan Hamba Allah.”
- Toggle “Isi nama sendiri” off by default: read-only display “Hamba Allah”, helper “Diisi otomatis · tidak dapat diedit”. On: editable name field with placeholder “Masukkan nama kamu” and helper “Nama ini akan tampil di tracker kamu.” Optional display name, 1–80 Unicode characters if supplied; trim; blank falls back to Hamba Allah. A pseudonym is allowed. Toggle off discards custom name for submission.
- Required “Email Aktif” with helper “Digunakan untuk mengirimkan Khatam ID” and example placeholder `khatam@email.com`. Validate syntactically, do not claim that syntactic validity proves mailbox ownership. Show email purpose/privacy notice before submission: “Email digunakan untuk mengirim dan membantu memulihkan akses Khatam ID, bukan untuk promosi.” Transactional email includes Khatam ID and passwordless access OTP when requested. No OTP gate during initial setup; recovery/new-device access requires verified mailbox. Do not add marketing consent or password.
- Info icon opens an explainer sheet “Khatam ID”: explains reference ID for the journey, sample `KH-234-567` explicitly marked **Contoh**, preview of current plan (not fake numbers), dismiss “Mengerti”. No real ID generated here.
- CTA “Lanjutkan”; disabled for invalid email or pending request. On submit: validate on client and server, prevent duplicate submit, save DB record + outbox, attempt email, show persisted result. Loading copy “Menyiapkan perjalanan khatam kamu…”. DB error -> keep inputs and show retry; ambiguous network outcome -> retry same idempotency key. No success state on DB failure.

### S05 — Success: Alhamdulillah!

- Logo, calm completion illustration; title “Alhamdulillah!”, green subtitle “Tracker khatam berhasil dibuat”; copy “Mulai hari ini, setiap bacaan yang kamu catat akan membawamu lebih dekat menuju khatam.” 
- ID card: status message derived from server (see section 9), large actual `KH-XXX-XXX`, copy icon with accessible label and toast “Khatam ID berhasil disalin”. Explain “Simpan Khatam ID agar kamu bisa mengakses perjalanan khatam kamu kapan saja.”
- “Simpan ke Notes”: use native Web Share when available with plain-text ID and plan; user chooses destination (Notes not guaranteed). Fallback copy plain-text summary, show clear feedback, label fallback “Salin untuk disimpan”. No direct integration with Apple Notes promised. Do not include private email in shared payload.
- Identity summary shows saved display name + email only within authorized creation session.
- “Rencana Khatam” card: three summary cells: Target Khatam (date), Target Harian (ayat/hari), Estimasi Selesai (duration). Use DB values for both modes. Add start date in secondary line if necessary for clarity.
- Reassurance: “Konsistensi lebih penting daripada banyak di awal. Sedikit demi sedikit, insyaAllah sampai khatam.”
- “Mulai Tracking” is enabled and opens `/tracker` using the server-issued journey session; never require retyping the ID on the creation device. “Kembali ke Beranda” active; returning clears draft but does not delete journey. Do not lose access to retry if email pending: allow user to stay on this screen and copy ID; retry is available while receipt remains valid.

### S06 — Verifikasi akses (NEW, only when no trusted session)

- Minimal same-brand screen: “Verifikasi akses tracker”; explain “Masukkan email yang kamu gunakan saat membuat Khatam ID.” Ask email then send one-time code if it matches. Return generic response whether ID/email match or not; do not expose masked email before proof of ownership. 6-digit code, paste/autofill `one-time-code`, resend countdown, back/change input. CTA “Verifikasi & Masuk”. Use section 9 security rules. No password or account registration.
- Loading, wrong/expired code, rate limit, send failure and retry states. On verified success set journey-scoped session, redirect to tracker. Do not reveal reading progress, name or email before authorization.

### S07 — Dashboard Tracker (NEW)

- Header original logo, compact ID chip with copy action, greeting “Assalamu’alaikum, {displayName}”, optional menu “Keluar / Hapus histori perangkat”. Calm, mobile-first; no admin sidebar or gamified streaks. No leaderboard.
- Primary light-green “Perjalanan khatam kamu” card: accessible progress bar + percentage, `versesRead / 6.236 ayat`, sisa ayat, bacaan terakhir (or “Belum ada bacaan yang dicatat”), next unread position (or finished). Show planned start and current status PLANNED/ACTIVE/COMPLETED; if overdue show neutral “Tanggal target telah berlalu. Kamu tetap bisa melanjutkan bacaan.”
- “Target bacaan” card: target harian, bacaan yang dicatat hari ini (exclude baseline), sisa target hari ini, and mode-specific deadline/estimate; distinguish initial plan from current target and projected finish. Display “Target tanggal” vs “Estimasi selesai” correctly. If today is before start, label planned status; allow voluntary early recording with explicit confirmation and preserve original plan start date. No negative counts or divide-by-zero.
- Prominent “Catat Bacaan” CTA; secondary microphone action “Catat dengan suara” opens same logging screen with voice option, not automatic listening. Display recent history ordered by timestamp (latest 10, load more cursor); each entry date/time, previous → new bookmark, count of newly recorded ayat; initial baseline as separate “Bacaan sebelum memulai tracker” entry/summary (not included in today’s count). No fake activity.
- Empty, loading, fetch error with retry, expired session, completed states. Refresh from server on navigation, after log success, and on tab focus when practical; preserve selected journey isolation.

### S08 — Catat Bacaan (NEW)

- Back arrow, “Catat bacaan terakhir”, current bookmark and next unread hint. Manual mode has searchable surat and ayat inputs with range helper, optionally prefill last surat only; do not prefill a misleading new ayat. CTA “Tinjau Bacaan” / “Simpan Bacaan” after review.
- Voice mode: microphone button with text “Ucapkan surat dan ayat terakhir”; example “Surat Al-Baqarah 120”; states idle, permission, listening, processing, resolved, unclear, denied, unsupported, network error, timeout, cancel. Display recognized text and auto-fill the same editable manual fields. User confirms before any write; no autonomous save on recognition. On unsupported/denied/unrecognized input use manual without losing current input. See voice contract in section 9.
- Preview: “Bacaan yang akan dicatat”, previous position → proposed position, newly read ayat, resulting total/percent, remaining. Explain “Ayat terakhir yang sudah selesai kamu baca.” If a large jump (proposed > 300 ayat) show explicit confirmation of continuous reading; never fabricate a reading event for an earlier position. Same position: neutral “Bacaan ini sudah tercatat”, no new log. Earlier position: error “Posisi ini lebih awal dari bacaan terakhir kamu.” No correction/edit in this MVP. If stale version, reload latest and reconfirm. Disable duplicate submits; keep idempotency key on network retry. Cancel/back never saves.

### S09 — Bacaan berhasil dicatat (NEW)

- After DB commit only: check icon, “Alhamdulillah!”, “Bacaan kamu berhasil dicatat.” Display saved surat/ayat, added ayat, current progress, remaining, updated target/estimated completion. CTA “Kembali ke Tracker”. On refresh use authorized persisted log receipt, not client-only state. On failure stay on review, retain inputs and offer retry with same request key.
- If log reaches An-Nas ayat 6: success becomes “Alhamdulillah, kamu telah khatam!” with 100%, date selesai, 0 remaining. Dashboard completed state retains history and disables new logging; CTA “Mulai perjalanan baru” explicitly starts setup with new ID. No unsolicited social sharing.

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

### Canonical Quran metadata and semantics
- Use local versioned dataset of 114 surahs and 6,236 numbered verses (Hafs/Kufan convention as in v1). Source: Tanzil Quran metadata `https://tanzil.net/res/text/metadata/quran-data.xml` or verified equivalent; record source/version/license, validate 114 consecutive IDs, per-surah verse counts and sum 6236 at build/test. Add Indonesian name aliases independently; no Quran text API required. Pin dataset convention to each journey; do not silently migrate numbering. 604 pages is approximate only; omit page estimates where accuracy is not established.
- Reading is sequential from Al-Fatihah. A bookmark represents the last **completed** verse inclusive, not a range or proof of actual reading. `globalIndex(surah, ayah) = sum(verseCounts of prior surahs) + ayah`. `versesRead = globalIndex` or 0 before start; `remaining = 6236 - versesRead`; `progress = versesRead / 6236 * 100`. Display percentage with one decimal, never round unfinished to 100%. Map next unread globalIndex + 1 back to surat/ayat, or null at completion.
- Setup baseline counts toward total, not today’s logged reading. Later updates only move forward; `delta = newGlobalIndex - currentGlobalIndex`. Never add the new global index to previous count. All validation/calculations on server; client preview uses shared pure functions.
- Calendar dates in Asia/Jakarta, ISO YYYY-MM-DD, inclusive start/end; no millisecond division. Start today/future for setup, same-day deadline valid; daily starts server-local today. Preserve original start date even with early reading. No negative duration. Dates and all math dynamic, not reference values.

### Creation calculations (after Step 3)

`R = totalVerses - baselineVersesRead`, require R > 0. DATE: `N = dayDifference(targetDate, startDate)+1`; `plannedDailyTarget = ceil(R/N)`, fixed deadline; optionally show projected days `ceil(R/plannedDailyTarget)` separately. DAILY: keep selected `plannedDailyTarget` (integer 1..6236), `N = ceil(R/plannedDailyTarget)`, `targetDate = addDays(startDate, N-1)`. Final-day count `R - quota*(ceil(R/quota)-1)`; never above remaining. Shortcut 6/12/18 months clamps month end. Optional months estimate = days/30.44, rounded one decimal; never used for calendar arithmetic.

### Tracker calculations after each persisted log and at each dashboard read

- Keep `plannedDailyTarget`, `plannedDurationDays`, original `targetDate` immutable (initial deadline for DATE, initial estimate for DAILY). `todayRead = sum(delta of logs on Jakarta today)`; baseline excluded. `anchor = max(today, startDate)`.
- DATE, before/on deadline: `daysLeft = dayDifference(targetDate, anchor)+1`. To avoid daily target jumping after each same-day entry, compute `dayOpeningRemaining = remaining + todayRead` when anchor=today (otherwise use remaining), `currentDailyTarget = ceil(dayOpeningRemaining/daysLeft)`, `todayRemaining = min(remaining, max(0,currentDailyTarget-todayRead))`. If todayRead exceeds recalculated target, show 0 todayRemaining; never require extra reading. For future start with early logs, today target not yet active; show planned start and next scheduled quota. Deadline never shifts automatically. If overdue, `daysLeft=0`, show no deadline-based quota (null); use initial quota as optional suggested routine, and estimate based on it with label “Estimasi jika mengikuti target awal”, not a changed deadline.
- DAILY: `currentDailyTarget = plannedDailyTarget`, `todayRemaining = min(remaining, max(0,quota-todayRead))` on/after start. Forecast assumes up to today's remaining quota today, then quota on subsequent days. Future start: forecast from start with full quota. DATE optional forecast using current quota and remaining today, clearly separate from deadline. Algorithm: if R>0 and today available quota A>0, finish `anchor + ceil(max(0,R-A)/quota)` days; if A=0, finish `anchor + ceil(R/quota)` days. For future start A=min(R,quota). For overdue DATE use initial quota and same A rule. Remaining duration = inclusive calendar days from anchor to projected finish, if displayed; separately label days to deadline. Recompute when day changes; no scheduled mutation needed. These are planning assumptions, not predictions of user behavior.
- At R=0 set COMPLETED, completedAt timestamp once, percentage 100, remaining/targets 0, no next verse, actual completed date; do not run division. Future start statuses: PLANNED before start unless user confirmed early recording (ACTIVE once logged); otherwise ACTIVE. Overdue is computed flag, not failure. No automatic resets.
- All log calculations in atomic transaction with row lock or compare-and-swap `version`, prevent out-of-order regressions. Concurrent stale writes return 409 with fresh state and require reconfirmation. Same idempotency key + canonical payload returns prior log, not new log; different payload 409. Same position on new key returns no-op, earlier position rejected. No negative deltas or duplicate history. Log timestamps server-generated.

### Test fixtures (not UI constants)

| Scenario | Expected |
|---|---|
| Al-Fatihah 7 | 7 read; next Al-Baqarah 1 |
| Al-Baqarah 100 | 107 read; 6,129 remaining |
| Al-Baqarah 120 | 127 read; 6,109 remaining; next Al-Baqarah 121 |
| 100 → 120 in Al-Baqarah | +20, not +127 |
| Al-Baqarah 286 → Ali 'Imran 1 | +1 |
| DATE 2027-01-01 to 2027-12-31, no baseline | 365 days, 18/day |
| DATE same dates, baseline 107 | 365 days, 17/day |
| DATE same day, baseline 107 | 6,129/day |
| DATE 2028-02-28 to 2028-03-01, baseline 0 | 3 days, 2,079/day |
| DAILY 20, baseline 0 | 312 days, final 16 |
| DAILY 20, baseline 127 | 306 days, final 9 |
| DAILY 20, baseline 107, then log Baqarah 120 today | 127 total, +20 today, todayRemaining=0, 6,109 remaining, projected finish today+306 days |
| Same day 2 logs +10 and +5, DAILY 20 | todayRead 15, todayRemaining min(R,5) |
| An-Nas 6 on tracker | 6236, 100%, completed |
| Invalid | surat 0/115, ayat 0/fraction/too high, negative quota, invalid dates rejected |
| Stale/duplicate/backward/overdue/future-start | No double-count, no negative targets, safe review/rejection |

## 8. Technical architecture

Recommended (not mandated by source design): Next.js App Router + TypeScript strict + Tailwind CSS + customized shadcn/ui + Lucide; Prisma + PostgreSQL (Neon/Supabase or local PostgreSQL), Zod + React Hook Form, date-fns or equivalent calendar-safe utilities, Resend + React Email, Vercel deployment. Choose mutually compatible maintained versions at implementation, use existing lockfile/package manager if applicable, otherwise npm. Use server-side Node runtime for DB/email. No separate Express service necessary. Keep vendor integration behind adapters. Do not expose credentials to client bundles.

Suggested project structure (adapt to repo):

```
src/app/page.tsx
src/app/setup/{page.tsx,date/page.tsx,daily/page.tsx,resume/page.tsx,identity/page.tsx,success/page.tsx}
src/app/tracker/{page.tsx,access/page.tsx,log/page.tsx,log/success/page.tsx}
src/app/api/tracker/{access/request,access/verify,session,logout,progress,logs}/route.ts
src/components/tracker/
src/lib/quran/{metadata,position,aliases}.ts
src/lib/voice/{recognition,parse-command}.ts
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
| versesPerDay, durationDays | int, positive; immutable original plan quota/duration (aliases plannedDailyTarget/plannedDurationDays) |
| baselineVersesRead | int, default 0; immutable setup baseline |
| baselineSurah, baselineAyah | nullable int; both null for start from beginning |
| versesRead | int, 0..6236; current canonical position |
| lastReadSurah, lastReadAyah | nullable int; derived from versesRead |
| metadataVersion | string, pinned canonical dataset |
| version | int, default 0, increment on log |
| completedAt | nullable timestamp |
| status | enum PLANNED / ACTIVE / COMPLETED; computed effective ACTIVE when start arrives; persisted on log |
| createdAt, updatedAt | timestamps |

`CreationReceipt`: id UUID, unique digest of high-entropy client request key (idempotency), canonical payload digest, journeyId unique FK, digest of high-entropy receipt token or signed server session binding, expiresAt, createdAt. Receipt expiry 24h proposed; idempotency records survive receipt expiry for at least 7 days (configurable), no replay access without original proof of possession. Do not use public Khatam ID to authorize receipt. Prefer a server-signed/opaque high-entropy HttpOnly cookie with Secure in production and SameSite=Lax; bind request key to same anonymous browser session and payload. Initialize session before submit. Same key + changed payload returns 409; retry same key + same payload + same session returns existing journey. Do not grant receipt to unauthenticated arbitrary callers who supply only an ID or email.

`EmailOutbox`: id UUID, journeyId FK, templateType KHATAM_ID, unique (journeyId, templateType), status PENDING/SENDING/ACCEPTED/DELIVERED/FAILED/BOUNCED, attemptCount, nextAttemptAt, leaseUntil, providerMessageId nullable, lastErrorCode (sanitized), acceptedAt, deliveredAt, timestamps. Outbox row created in same DB transaction as journey and creation receipt. Index status+nextAttemptAt. Unique provider event IDs (separate event table) if webhook implemented. No email body or credentials in logs. Do not duplicate journeys or emails on retries.

`ReadingLog`: UUID, journeyId FK, previousGlobalIndex, newGlobalIndex, surahNumber, ayahNumber, deltaVerses, source MANUAL/VOICE, recordedAt server timestamp, readingDate Jakarta date, requestKeyDigest, payloadDigest, resultingVersion. Unique(journeyId, requestKeyDigest), index(journeyId, recordedAt, id), index(journeyId, readingDate). Positive delta only; baseline is journey metadata, not a fabricated historic log. No raw voice audio/transcripts stored. Keep log and journey update atomic.

`TrackerSession`: UUID, journeyId FK, tokenDigest unique, createdAt, expiresAt, revokedAt, lastUsedAt. Opaque high-entropy HttpOnly Secure SameSite=Lax cookie (session-only by default; 30 days max when opt-in remember), scoped authorization; rotate on verification and creation; revoke on logout. Single selected journey per browser session. `AccessChallenge`: opaque UUID, journeyId nullable for generic responses, hashed/HMAC OTP bound to challenge and browser session, expiresAt, attemptCount, consumedAt, resend cooldown; store only needed values. OTP outbox separate from initial ID outbox (unique challenge/send key, short expiry, no expired code delivery; encrypted short-lived send payload if queued, purge after use; never log code). Use same provider adapter and failure semantics where applicable.

Migration: additive fields with baseline 0, version 0, metadataVersion pinned, preserve v1 IDs, email/outbox, receipts and planned values. Existing v1 rows have zero progress; verify this before backfill; do not overwrite nonzero progress if actual repo already has tracking. Keep old creation payload working by defaulting missing startPosition to BEGINNING; no destructive reset. Use staged migration/test against copy of existing DB. Do not grant access based solely on existing ID.

Khatam ID generation: cryptographically secure random integer from 000000 to 999999, pad 6 digits, split 3+3 with prefix KH. Enforce unique DB constraint and retry collision with bounded retries; return safe 503 if exhausted. This six-digit namespace is limited to 1M IDs and guessable: never use it as secret or sole access proof. Future scale may require longer IDs; do not silently change reference format now.

## 9. API and email workflow

### POST `/api/khatam`

Requires same-origin creation session, high-entropy idempotency key header and validated body. Example DATE request (illustrative):

```json
{
  "mode": "DATE",
  "startDate": "2027-01-01",
  "targetDate": "2027-12-31",
  "startPosition": {"type": "RESUME", "surahNumber": 2, "ayahNumber": 100},
  "useCustomName": false,
  "email": "test@example.com"
}
```

DAILY request uses `mode: "DAILY"`, `versesPerDay` and no client dates. Both modes accept `startPosition: {type: "BEGINNING"}` or RESUME with integer surahNumber and ayahNumber. Reject invalid or completed baseline. Compute server-side; persist baseline, issue journey session after commit, optionally remember device if explicitly requested. `displayName` optional when useCustomName=true. Reject unexpected or invalid mode-specific fields. Return 201 for first creation or 200 for authorized idempotent replay with persisted summary and `emailStatus`; do not leak receipt token in JSON/URL. Return 400 validation (field errors), 409 idempotency conflict, 429 rate limit with retry guidance, 503 transient failure. Error copy Indonesian; do not expose stack traces. Never echo raw HTML or secrets.

Example response (illustrative):

```json
{
  "khatamId": "KH-234-567",
  "displayName": "Hamba Allah",
  "plan": {
    "mode": "DATE",
    "startDate": "2027-01-01",
    "targetDate": "2027-12-31",
    "versesPerDay": 17,
    "durationDays": 365,
    "baselineVersesRead": 107,
    "versesRead": 107,
    "remainingVerses": 6129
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

From: `Khatamku <verified-sender@your-domain>` (placeholder only; configure real verified domain/address). To: saved normalized email. Provide HTML and plain-text alternatives, no trackers, no external images required for readability, responsive accessible layout. Brand logo optional absolute hosted URL, not a local path. Escape display name. No marketing content. Include link to configured homepage for tracker entry (no ID/token in URL); no bypass of verification.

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

Bacaan awal: {{baselinePositionOrBeginning}}
Sisa bacaan saat rencana dibuat: {{initialRemaining}} ayat

Simpan email dan Khatam ID ini. Buka {{appUrl}} dan masukkan Khatam ID untuk melanjutkan tracking. Perangkat baru memerlukan verifikasi email.

Konsistensi lebih penting daripada banyak di awal.
Sedikit demi sedikit, insyaAllah sampai khatam.

Khatamku
Khatam Qur’an adalah perjalanan, bukan perlombaan.

Jika kamu tidak membuat rencana ini, kamu dapat mengabaikan email ini.
```

### Tracker API contract (NEW)

| Method / path | Behavior |
|---|---|
| POST `/api/tracker/access/request` | Validate ID; if session already authorizes it, return `AUTHORIZED`. Otherwise return generic `EMAIL_REQUIRED` if email omitted (regardless of existence); with entered email return generic `CHALLENGE` for valid-shaped requests, even mismatches; send OTP only to stored matching email. No public existence check. |
| POST `/api/tracker/access/verify` | Verify challenge-bound code, expiry, rate limits and browser binding; issue authorized session. Generic errors. |
| GET `/api/tracker/session` | Return authorized current ID (for autofill), never raw token; otherwise unauthenticated. |
| POST `/api/tracker/logout` | Revoke current session, clear cookies and local hint. |
| GET `/api/tracker/progress` | Authorized snapshot: mode, displayName, ID, baseline/current/next, plan, todayRead, current quota, remaining, deadline/estimate, status/version. No private email necessary. |
| GET `/api/tracker/logs?cursor=...` | Authorized paginated history, stable cursor, latest first; no cross-journey lookup. |
| POST `/api/tracker/logs` | Authorized `{surahNumber, ayahNumber, source, expectedVersion}`, Idempotency-Key header. Recompute global index and delta; atomic log + progress update, return persisted log and fresh snapshot. |
| GET `/api/tracker/logs/latest-receipt` | Authorized last committed log confirmation bound to session; no fabricated success on direct URL. |

New log: 201; replay: 200 with same log and current snapshot (not stale progress); same bookmark: 200 NO_CHANGE (no success-as-new-log); invalid input: 400/422; unauthorized: 401/403; backward/stale/key conflict: 409 distinct safe codes; rate limited: 429; DB failure: 503. No PII in errors. Example after prior Al-Baqarah 100:

```json
{"surahNumber":2,"ayahNumber":120,"source":"VOICE","expectedVersion":0}
```

Example persisted result excerpt: `deltaVerses:20`, `versesRead:127`, `remainingVerses:6109`, `lastRead:{surahNumber:2,ayahNumber:120}`, `nextRead:{surahNumber:2,ayahNumber:121}`, `version:1`. Source is informational (manual/voice), not proof of actual reading. Use authenticated session to infer journey ID; never trust client-supplied target journey, counts or timestamps.

### Passwordless access and remembered ID

- Initial creation grants private session on same device; “Mulai Tracking” directly enters dashboard. Existing valid session for entered ID also enters immediately. A different ID never inherits authorization from current session. New/expired device: enter ID + registered email, receive OTP. No password. 6-digit OTP via cryptographic RNG, TTL 10 min, max 5 attempts/challenge, resend cooldown 60s, replace/expire previous code, single-use, timing-safe verification; HMAC with server secret and challenge binding, not plaintext or unhashed six-digit secrets. Durable IP/ID/email limits (suggest 5 requests per 15 min and cap daily, avoid account enumeration). Generic response for mismatched ID/email, invalid code or challenge; avoid timing leaks. OTP send must be real in production; no universal code. Expired/bounced email path offers retry or configured support (no invented address). Without email ownership proof on a new device, do not grant access.
- Optional remembered ID hint: store only canonical ID after successful authorized access and explicit opt-in, most recent only; no email, name, raw tokens or progress in localStorage. Clear on logout/forget. Valid session may autofill from server. Remembered ID is a convenience, never authentication; on shared devices opt-in off by default. Honor browser clearing storage. Session token cookie separate; no tokens in JS storage. Authentication and verification decisions are v2 security additions, not in original visual flow.

### Voice command contract (NEW)

- Use browser Web Speech API `SpeechRecognition` / `webkitSpeechRecognition` via feature-detected adapter in client component, locale `id-ID`, single utterance, bounded session, final transcript only. Start solely after microphone click, disclose that browser recognition may send audio to its own speech service, ask permission, show listening state and stop/cancel; abort on navigation/unmount; no background recording. No audio uploaded to our server or stored; no transcript analytics. Web Speech API has limited browser support and may require network; always provide manual input. Reference: https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition . Do not require paid AI/LLM for this structured command. If no supported recognition browser, disable microphone with clear explanation, not fake voice success. A future speech-to-text adapter is separate scope.
- Deterministic parser: normalize case/spacing/diacritics/hyphens/punctuation; recognize optional “surat/surah”, optional “ayat”, match longest exact alias against verified 114-surah lexicon, parse integer digits or supported Indonesian number words (1–286, e.g. seratus dua puluh). Preserve original text only in transient UI. No fuzzy auto-selection if alias ambiguous, missing number, multiple verses or unsupported format. Show suggestions for explicit user selection; never guess a valid verse. Validate against actual surat's max ayat, then fill shared fields. The parser must not treat digits in surat names as ayat; handle ambiguity via manual review.

| Spoken transcript | Expected |
|---|---|
| surat al baqarah 120 | Al-Baqarah 120 |
| Al Baqarah ayat seratus dua puluh | Al-Baqarah 120 |
| al fatihah 7 | Al-Fatihah 7 |
| surat an nas ayat 6 | An-Nas 6 |
| al baqarah 999 | Invalid verse; no save |
| al baqarah / ayat 120 | Incomplete separately; ask for missing field |
| multiple possible surahs or ayat | Unclear; explicit review/manual edit |

- Always show interpreted surat/ayat, editable, previous/current comparison and confirmation before POST. User may cancel or correct misrecognition. Label source VOICE only if recognized result contributed to saved position; if switched to entirely manual use MANUAL. Use same endpoint/validation/idempotency as manual. Automated tests can inject transcripts using a test adapter; actual microphone smoke test requires supported browser/device and user permission; report results separately.

## 10. Privacy, reliability and security

- Anonimitas berarti nama tampilan boleh Hamba Allah, bukan anonimitas penuh: email tetap disimpan untuk tujuan transaksional. Show this distinction in privacy notice. No extra demographics, phone or password. Do not market to email addresses.
- Store minimum data needed, restricted DB access, TLS in production, provider secrets server-only, redact emails/IDs in logs and error reporting. No public list, public record by ID, or public email lookup. No PII in analytics, URL, localStorage or client errors; only opt-in ID hint allowed in localStorage as specified in section 9.
- Protect POST routes with same-origin/CSRF controls and durable abuse limits; validate all inputs server-side, parameterize ORM, escape HTML, limit request size. Use high-entropy receipt/session and idempotency tokens with expiry and no-store responses. Receipt authorizes only own creation summary/retry; separate journey session grants tracker access after creation or OTP verification. Public six-digit ID is not sufficient. Initial email delivery does not establish mailbox ownership; verify on new/expired devices. Do not expose private tracker data before authorization. Enforce ownership on every query and mutation; revoke sessions on logout. Never log audio, transcript, OTP or private reading history.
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
- [ ] Success page reads persisted record, shows name/email/plan/ID, copy/share, and working “Mulai Tracking”.
- [ ] Reload of success is authorized and accurate; another browser or guessed ID cannot fetch summary/retry; expired receipt fails safely.
- [ ] Mobile 320/360/390/430px, tablet and desktop 1440px; no clipping, overflow or sticky CTA overlap; keyboard and contrast checked.
- [ ] README contains exact setup, migrations, env variables, testing, email sender verification, worker setup and deployment instructions; secrets absent from git.

### Additional v2 P0 acceptance criteria
- [ ] Landing retains original CTA; ID form normalizes input; opt-in autofill works, editable, cleared on logout, never authorizes by itself.
- [ ] Step 3 both modes and both baseline choices calculate actual remainder; all 114 surat selectable; invalid verse rejected, final verse during setup blocked, back/refresh safe.
- [ ] Existing v1 journeys/IDs/email status survive migration; legacy create payload defaults to zero baseline.
- [ ] Creation device opens tracker directly; remembered valid session opens only matching journey; new device verifies matching email OTP; expired/wrong/reused codes, unknown IDs, ID enumeration, rate limits and unauthorized reads/writes tested.
- [ ] Dashboard reads DB, shows baseline distinctly, actual progress, remaining, next verse, target and history; no fake data; reload/day rollover/future and overdue state correct.
- [ ] Manual Al-Baqarah 100 → 120 adds 20 exactly; cross-surah boundary accurate; same/backward/invalid positions do not create logs; large jump requires confirmation in UI.
- [ ] Voice parses supported Indonesian commands/digits/number words, auto-fills editable inputs, never saves without confirmation; unsupported browser, denial, timeout, cancellation, unclear or out-of-range speech fallback works.
- [ ] Log write atomic with optimistic concurrency; same key replay idempotent, changed payload rejected, concurrent stale updates reconfirm, failure leaves progress unchanged and input retryable.
- [ ] Success shown only after persisted log, correct updated totals/history after navigation/reload; baseline excluded from today's count; 100% only after An-Nas 6; completed state prevents duplicate logs and allows explicit new journey.
- [ ] Test real email ID and OTP in authorized inbox plus real microphone on supported browser (record tested browser/device); manual works independently on unsupported browsers. Automated voice fixtures are not evidence of real microphone support.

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
OTP_HMAC_SECRET=
# OTP_ENCRYPTION_KEY= # if encrypted OTP outbox is used
CRON_SECRET=
# EMAIL_WEBHOOK_SECRET=
APP_TIMEZONE=Asia/Jakarta
```

Document local setup (dependency install, database provisioning, env file, Prisma migrate/generate, development start), test DB isolation, deployment config, production migrations, sender domain DNS verification, email worker scheduling, secret configuration and smoke test. Provide a local development option that renders/logs only sanitized test email metadata or writes test artifacts, explicitly marked NOT SENT; UI must not claim actual delivery in that mode. No provider credentials or domain access are included in attachments. Use real sender only after domain verification. Do not deploy to production or send to arbitrary recipients without approval.

## 13. Implementation order and handoff

1. Read all references and inspect existing repo; inventory working v1 features, migrations and tests. Do not delete database or regenerate IDs. Record baseline test results.
2. Add validated canonical metadata, alias and shared bookmark/calculation modules; tests first. Add backward-compatible Prisma migrations and seed only reference metadata (not fabricated user data).
3. Update landing ID form and setup Step 3; update all step indicators, navigation, identity payload, creation persistence, summary and email. Regression test both existing paths and new baseline paths.
4. Implement secure journey sessions, passwordless OTP, remembered ID hint, guards/rate limits; activate success CTA. Verify ID email and OTP via real adapter when authorized.
5. Build dashboard, history, manual logging preview and atomic log API, persisted success and completion. Test concurrency and failure states.
6. Add speech adapter and deterministic parser; auto-fill shared input with explicit review. Test browser support, permissions, fallback, and real microphone where available.
7. Responsive/accessibility pass, security review, run typecheck/lint/unit/integration/e2e/build. README documents exact local setup, migration upgrade, email/OTP worker, supported-browser limitations, real verification steps, production configuration and known blockers. Report actual commands, outcomes, file tree, acceptance checklist, and assumptions. Do not stop at a static mockup.

## 14. Explicit product decisions / open items

- v2 scope derives from user requests and approved two-screen mockup: landing ID entry, optional resume bookmark after Step 2, dashboard, manual/voice log, success and updated progress. Tracker layout, history list, completion state and access verification are proposed extensions to make flow functional, not supplied visual screens.
- Original mockups contain inconsistent dates/durations; use actual calculations. Three planning steps (33/67/100%), then identity and success outside indicator. Use 6,236 verse convention, sequential bookmark inclusive of last completed verse; confirm alternative numbering before launch. No automatic assumptions about nonsequential reading.
- DATE deadline fixed; quota changes from remaining time/reading. DAILY quota fixed; projection moves with progress and calendar. Baseline not counted as reading today. Forecast assumptions and overdue state in section 7 are proposed. No backwards editing/corrections, no automatic deadline changes; future product decision if users need to correct accidental entries.
- ID format remains six digits as reference, but not secure enough as sole credential. Same authorized device goes straight in; new device verifies registered email with OTP. Opt-in remembered ID only, not authentication. No conventional account/password. Lost email recovery and email correction after creation remain out of scope; use only confirmed support destinations.
- Voice is structured command, not Quran recitation recognition. Browser support and recognition accuracy vary; manual input is mandatory fallback. Confirmation is intentional to prevent incorrect/irreversible progress. No external AI provider or raw audio storage required. Actual supported-browser/device matrix and microphone smoke testing required before release.
- History shows actual forward logs only. Completion at final verse, not religious verification. “Simpan ke Notes” uses share/copy fallback, no guaranteed Apple Notes destination. Existing brand, font proposal, stack, sender/provider and footer restrictions retained.
- Production blockers: database connection, verified email sender/domain, secrets, configured worker, authorized test inbox, verified metadata license/convention, real browser/microphone testing, retention/deletion policy, confirmed footer/support URLs. Document actual evidence; do not claim implementation or delivery without tests. No code/deployment performed by this PRD.

## 15. Change log

**v2.0 — 1 December 2026:** expanded scope from setup-only to tracking; revised routes, UI states, calculation engine, schema/migrations, access control, email content, voice command and acceptance criteria. Supersedes all v1 exclusions of tracking.

**v1.0:** initial onboarding, planning, identity, ID creation, transactional email and success flow.

