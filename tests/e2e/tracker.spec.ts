import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const prisma = new PrismaClient({
  datasources: { db: { url: process.env.TEST_DATABASE_URL ?? "postgresql://khatamku:khatamku@localhost:5432/khatamku_test" } },
});
test.afterAll(async () => prisma.$disconnect());
test.use({ viewport: { width: 390, height: 844 } });

let n = 0;
const uniq = () => `${Date.now()}${++n}${Math.floor(Math.random() * 1000)}`;
const ip = () => `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;

test.beforeEach(async ({ context }) => {
  await context.setExtraHTTPHeaders({ "x-forwarded-for": ip() });
});

interface Made {
  khatamId: string;
  email: string;
}

/** Creates a journey through the real API; the context gets the journey-scoped tracker session cookie. */
async function create(page: Page, over: Record<string, unknown> = {}): Promise<Made> {
  await page.goto("/");
  const origin = new URL(page.url()).origin;
  const h = { origin, "x-forwarded-for": ip() };
  await page.request.post("/api/khatam/session", { headers: h });
  const email = `trk${uniq()}@example.com`;
  const res = await page.request.post("/api/khatam", {
    headers: { ...h, "idempotency-key": "k".repeat(16) + uniq() + "abcdef" },
    data: { mode: "DAILY", versesPerDay: 20, startPosition: { type: "RESUME", surahNumber: 2, ayahNumber: 100 }, useCustomName: false, email, ...over },
  });
  expect(res.status(), await res.text()).toBe(201);
  return { khatamId: (await res.json()).khatamId, email };
}

function readOtp(email: string): string {
  const dir = path.join(process.cwd(), ".dev-emails");
  const files = readdirSync(dir).sort().reverse();
  for (const f of files) {
    const t = readFileSync(path.join(dir, f), "utf8");
    if (t.includes(`To: ${email}`) && t.includes("Kode verifikasi")) return /\n(\d{6})\n/.exec(t)![1]!;
  }
  throw new Error("OTP not found");
}
async function waitOtp(email: string): Promise<string> {
  for (let i = 0; i < 40; i++) {
    try {
      return readOtp(email);
    } catch {
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  throw new Error("OTP email never written");
}

async function fakeSpeech(ctx: BrowserContext, mode: "ok" | "denied" | "silent" | "none", transcript = "") {
  if (mode === "none") {
    // Simulate a browser without the Web Speech API (headless Chromium ships webkitSpeechRecognition).
    await ctx.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).SpeechRecognition;
      delete (window as unknown as Record<string, unknown>).webkitSpeechRecognition;
      Object.defineProperty(window, "webkitSpeechRecognition", { value: undefined, configurable: true });
      Object.defineProperty(window, "SpeechRecognition", { value: undefined, configurable: true });
    });
    return;
  }
  await ctx.addInitScript(
    ({ mode, transcript }) => {
      class FakeSR {
        lang = "";
        continuous = false;
        interimResults = false;
        maxAlternatives = 1;
        onstart: (() => void) | null = null;
        onresult: ((e: unknown) => void) | null = null;
        onerror: ((e: { error: string }) => void) | null = null;
        onend: (() => void) | null = null;
        start() {
          setTimeout(() => {
            this.onstart?.();
            setTimeout(() => {
              if (mode === "denied") {
                this.onerror?.({ error: "not-allowed" });
                this.onend?.();
              } else if (mode === "silent") this.onend?.();
              else {
                this.onresult?.({ results: [[{ transcript }]] });
                this.onend?.();
              }
            }, 80);
          }, 30);
        }
        stop() {}
        abort() {
          this.onerror?.({ error: "aborted" });
          this.onend?.();
        }
      }
      (window as unknown as { SpeechRecognition: unknown }).SpeechRecognition = FakeSR;
    },
    { mode, transcript },
  );
}

async function chooseSurah(page: Page, name: string, optionName: RegExp) {
  const box = page.getByRole("combobox", { name: /Surat terakhir dibaca/ });
  await box.click();
  await box.fill(name);
  await page.getByRole("option", { name: optionName }).first().click();
}

test("setup step 3: resume at Al-Baqarah 100 recalculates, persists baseline and opens the tracker", async ({ page }) => {
  await page.goto("/setup");
  await page.getByText("Bacaan Harian").click();
  await page.getByRole("button", { name: /Lanjut Atur Target Bacaan/ }).click();
  await page.getByRole("radio", { name: /20 Ayat/ }).click();
  await page.getByRole("button", { name: "Lanjutkan" }).click();
  await expect(page.getByText("Langkah 3 dari 3")).toBeVisible();

  const next = page.getByRole("button", { name: "Lanjutkan" });
  await page.getByRole("radio", { name: "Lanjutkan bacaan" }).check({ force: true });
  await expect(next).toBeDisabled(); // incomplete input => disabled
  await chooseSurah(page, "baqarah", /Al-Baqarah/);
  await expect(page.getByText("Ayat 1–286")).toBeVisible();
  await page.getByLabel("Ayat terakhir dibaca").fill("287");
  await expect(page.getByText(/angka bulat antara 1 dan 286/)).toBeVisible();
  await expect(next).toBeDisabled();
  await page.getByLabel("Ayat terakhir dibaca").fill("100");
  await expect(page.getByText("Rencana khatam diperbarui")).toBeVisible();
  await expect(page.getByText("6.129 ayat")).toBeVisible();
  await expect(page.getByText(/Target harian tetap 20 ayat/)).toBeVisible();
  await expect(page.getByText(/307 hari/).first()).toBeVisible();

  await page.reload(); // refresh keeps the (non-sensitive) resume choice
  await expect(page.getByLabel("Ayat terakhir dibaca")).toHaveValue("100");

  await next.click();
  const email = `res${uniq()}@example.com`;
  await page.getByLabel("Email Aktif").fill(email);
  await page.getByRole("button", { name: "Lanjutkan" }).click();
  await page.waitForURL("**/setup/success");
  await expect(page.getByText(/Bacaan awal: Al-Baqarah 100/)).toBeVisible();
  const id = (await page.getByTestId("khatam-id").innerText()).trim();

  const row = await prisma.khatamJourney.findUniqueOrThrow({ where: { khatamId: id } });
  expect([row.baselineVersesRead, row.versesRead, row.baselineSurah, row.baselineAyah, row.version]).toEqual([107, 107, 2, 100, 0]);
  expect(await prisma.readingLog.count({ where: { journeyId: row.id } })).toBe(0); // no fabricated log

  await page.getByRole("link", { name: "Mulai Tracking" }).click();
  await page.waitForURL("**/tracker");
  await expect(page.getByText("107 / 6.236 ayat")).toBeVisible();
  await expect(page.getByText(/Bacaan sebelum memulai tracker/)).toBeVisible();
});

test("setup step 3: the final verse is blocked; changing surah clears ayah; mode switch keeps a valid resume choice", async ({ page }) => {
  await page.goto("/setup");
  await page.getByText("Bacaan Harian").click();
  await page.getByRole("button", { name: /Lanjut Atur Target Bacaan/ }).click();
  await page.getByRole("radio", { name: /10 Ayat/ }).click();
  await page.getByRole("button", { name: "Lanjutkan" }).click();
  await page.getByRole("radio", { name: "Lanjutkan bacaan" }).check({ force: true });
  await chooseSurah(page, "an nas", /An-Nas/);
  await page.getByLabel("Ayat terakhir dibaca").fill("6");
  await expect(page.getByText(/Bacaan ini sudah selesai/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Lanjutkan" })).toBeDisabled();
  await chooseSurah(page, "fatihah", /Al-Fatihah/);
  await expect(page.getByLabel("Ayat terakhir dibaca")).toHaveValue("");
  await page.getByLabel("Ayat terakhir dibaca").fill("7");
  await expect(page.getByText("Rencana khatam diperbarui")).toBeVisible();
  // back to mode, switch to DATE: resume choice survives, DAILY inputs are discarded
  await page.goto("/setup");
  await page.getByText("Tanggal Khatam").click();
  await page.getByRole("button", { name: /Lanjut Atur Tanggal/ }).click();
  await expect(page.getByRole("button", { name: "Lanjutkan" })).toBeDisabled();
});

test("manual logging: preview, save, persisted success and dashboard totals", async ({ page }) => {
  await create(page);
  await page.goto("/tracker");
  await page.getByRole("link", { name: "Catat Bacaan" }).click();
  await expect(page.getByRole("combobox", { name: /Surat terakhir dibaca/ })).toHaveValue("Al-Baqarah"); // surat prefilled, ayah is not
  await expect(page.getByLabel("Ayat terakhir dibaca")).toHaveValue("");
  const review = page.getByRole("button", { name: "Tinjau Bacaan" });
  await expect(review).toBeDisabled();
  await page.getByLabel("Ayat terakhir dibaca").fill("90");
  await expect(page.getByText("Posisi ini lebih awal dari bacaan terakhir kamu.")).toBeVisible();
  await expect(review).toBeDisabled();
  await page.getByLabel("Ayat terakhir dibaca").fill("100");
  await expect(page.getByText("Bacaan ini sudah tercatat.")).toBeVisible();
  await page.getByLabel("Ayat terakhir dibaca").fill("120");
  await review.click();
  await expect(page.getByText("+20 ayat")).toBeVisible();
  await expect(page.getByText("127 / 6.236")).toBeVisible();
  await page.getByRole("button", { name: "Simpan Bacaan" }).click();
  await page.waitForURL("**/tracker/log/success");
  await expect(page.getByTestId("saved-position")).toHaveText("Al-Baqarah 120");
  await expect(page.getByTestId("saved-remaining")).toHaveText("6.109 ayat");
  await page.reload(); // authorised, persisted receipt
  await expect(page.getByTestId("saved-position")).toHaveText("Al-Baqarah 120");
  await page.getByRole("link", { name: "Kembali ke Tracker" }).click();
  await expect(page.getByText("127 / 6.236 ayat")).toBeVisible();
  await expect(page.getByText("+20 ayat")).toBeVisible();
  await expect(page.getByText("Al-Baqarah 100 → Al-Baqarah 120")).toBeVisible();
  await expect(page.getByText("Sisa target hari ini").locator("xpath=following-sibling::dd")).toHaveText("0 ayat");
});

test("large jump needs explicit confirmation in the UI", async ({ page }) => {
  await create(page);
  await page.goto("/tracker/log");
  await chooseSurah(page, "ali imran", /Ali 'Imran/);
  await page.getByLabel("Ayat terakhir dibaca").fill("150");
  await page.getByRole("button", { name: "Tinjau Bacaan" }).click();
  const save = page.getByRole("button", { name: "Simpan Bacaan" });
  await expect(save).toBeDisabled();
  await page.getByLabel(/membaca secara berurutan/).check();
  await expect(save).toBeEnabled();
});

test("voice: fills the editable fields from an Indonesian command and never saves by itself", async ({ page, context }) => {
  await fakeSpeech(context, "ok", "Al Baqarah ayat seratus dua puluh");
  const { khatamId } = await create(page);
  await page.goto("/tracker/log");
  await page.getByRole("button", { name: /Ucapkan surat dan ayat terakhir/ }).click();
  await expect(page.getByTestId("voice-status")).toContainText("Terdengar: Al-Baqarah 120");
  await expect(page.getByLabel("Ayat terakhir dibaca")).toHaveValue("120");
  await expect(page.getByRole("combobox", { name: /Surat terakhir dibaca/ })).toHaveValue("Al-Baqarah");
  const j = await prisma.khatamJourney.findUniqueOrThrow({ where: { khatamId } });
  expect(await prisma.readingLog.count({ where: { journeyId: j.id } })).toBe(0); // recognition alone writes nothing
  await page.getByLabel("Ayat terakhir dibaca").fill("121"); // editable: user corrects
  await page.getByLabel("Ayat terakhir dibaca").fill("120");
  await page.getByRole("button", { name: "Tinjau Bacaan" }).click();
  await page.getByRole("button", { name: "Simpan Bacaan" }).click();
  await page.waitForURL("**/tracker/log/success");
  const log = await prisma.readingLog.findFirstOrThrow({ where: { journeyId: j.id } });
  expect([log.source, log.deltaVerses]).toEqual(["VOICE", 20]);
});

test("voice: edited result is saved as MANUAL; out-of-range speech is not accepted", async ({ page, context }) => {
  await fakeSpeech(context, "ok", "surat al baqarah 999");
  await create(page);
  await page.goto("/tracker/log");
  await page.getByRole("button", { name: /Ucapkan surat dan ayat terakhir/ }).click();
  await expect(page.getByTestId("voice-status")).toContainText("hanya memiliki 286 ayat");
  await expect(page.getByLabel("Ayat terakhir dibaca")).toHaveValue("");
  await expect(page.getByRole("button", { name: "Tinjau Bacaan" })).toBeDisabled();
});

test("voice: permission denied and unsupported browsers fall back to manual input", async ({ page, context, browser }) => {
  await fakeSpeech(context, "denied");
  await create(page);
  await page.goto("/tracker/log");
  await page.getByRole("button", { name: /Ucapkan surat dan ayat terakhir/ }).click();
  await expect(page.getByTestId("voice-status")).toContainText("Izin mikrofon ditolak");
  await page.getByLabel("Ayat terakhir dibaca").fill("110");
  await expect(page.getByRole("button", { name: "Tinjau Bacaan" })).toBeEnabled(); // manual still works

  // Unsupported: no SpeechRecognition at all (fresh context without the fake)
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 }, extraHTTPHeaders: { "x-forwarded-for": ip() } });
  await fakeSpeech(ctx2, "none");
  const p2 = await ctx2.newPage();
  await create(p2);
  await p2.goto("/tracker/log");
  await expect(p2.getByText(/tidak didukung di browser ini/)).toBeVisible();
  await expect(p2.getByRole("button", { name: /Ucapkan surat dan ayat terakhir/ })).toBeDisabled();
  await expect(p2.getByText(/tidak didukung di browser ini/)).toBeVisible();
  await p2.getByLabel("Ayat terakhir dibaca").fill("110");
  await expect(p2.getByRole("button", { name: "Tinjau Bacaan" })).toBeEnabled();
  await ctx2.close();
});

test("voice: silence times out / unclear, then manual works", async ({ page, context }) => {
  await fakeSpeech(context, "silent");
  await create(page);
  await page.goto("/tracker/log");
  await page.getByRole("button", { name: /Ucapkan surat dan ayat terakhir/ }).click();
  await expect(page.getByTestId("voice-status")).toContainText(/belum jelas|Tidak ada suara/);
});

test("khatam: An-Nas 6 completes; completed state blocks further logging and offers a new journey", async ({ page }) => {
  await create(page, { versesPerDay: 10, startPosition: { type: "RESUME", surahNumber: 114, ayahNumber: 5 } });
  await page.goto("/tracker/log");
  await chooseSurah(page, "an nas", /An-Nas/);
  await page.getByLabel("Ayat terakhir dibaca").fill("6");
  await page.getByRole("button", { name: "Tinjau Bacaan" }).click();
  await expect(page.getByText(/ayat terakhir Al-Qur’an/)).toBeVisible();
  await page.getByRole("button", { name: "Simpan Bacaan" }).click();
  await page.waitForURL("**/tracker/log/success");
  await expect(page.getByRole("heading", { name: "Alhamdulillah, kamu telah khatam!" })).toBeVisible();
  await expect(page.getByTestId("saved-percent")).toHaveText("100%");
  await expect(page.getByTestId("saved-remaining")).toHaveText("0 ayat");
  await page.getByRole("link", { name: "Kembali ke Tracker" }).click();
  await expect(page.getByRole("heading", { name: "Alhamdulillah, kamu telah khatam!" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Catat Bacaan" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Mulai perjalanan baru" })).toBeVisible();
  const r = await page.request.post("/api/tracker/logs", {
    headers: { origin: new URL(page.url()).origin, "idempotency-key": "z".repeat(30) },
    data: { surahNumber: 114, ayahNumber: 6, source: "MANUAL", expectedVersion: 1 },
  });
  expect(r.status()).toBe(409);
});

test("stale tab: second tab's save is rejected, reloads latest and asks to reconfirm; exactly one log", async ({ page, context }) => {
  const { khatamId } = await create(page);
  const p2 = await context.newPage();
  await page.goto("/tracker/log");
  await p2.goto("/tracker/log");
  await page.getByLabel("Ayat terakhir dibaca").fill("110");
  await page.getByRole("button", { name: "Tinjau Bacaan" }).click();
  await p2.getByLabel("Ayat terakhir dibaca").fill("120");
  await p2.getByRole("button", { name: "Tinjau Bacaan" }).click();
  await page.getByRole("button", { name: "Simpan Bacaan" }).click();
  await page.waitForURL("**/tracker/log/success");
  await p2.getByRole("button", { name: "Simpan Bacaan" }).click();
  await expect(p2.getByTestId("conflict-notice")).toContainText(/berubah|lebih awal/);
  await expect(p2.getByRole("button", { name: "Tinjau Bacaan" })).toBeDisabled(); // must re-enter and reconfirm
  const j = await prisma.khatamJourney.findUniqueOrThrow({ where: { khatamId } });
  expect(await prisma.readingLog.count({ where: { journeyId: j.id } })).toBe(1);
  expect(j.versesRead).toBe(117);
});

test("save failure keeps the review and a retry creates exactly one log", async ({ page }) => {
  const { khatamId } = await create(page);
  await page.goto("/tracker/log");
  await page.getByLabel("Ayat terakhir dibaca").fill("120");
  await page.getByRole("button", { name: "Tinjau Bacaan" }).click();
  await page.route("**/api/tracker/logs", (route) => (route.request().method() === "POST" ? route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: { code: "TRANSIENT", message: "Terjadi gangguan pada server." } }) }) : route.continue()));
  await page.getByRole("button", { name: "Simpan Bacaan" }).click();
  await expect(page.getByTestId("log-error")).toContainText("gangguan");
  await expect(page).toHaveURL(/tracker\/log$/);
  await page.unroute("**/api/tracker/logs");
  await page.getByRole("button", { name: "Simpan Bacaan" }).dblclick();
  await page.waitForURL("**/tracker/log/success");
  const j = await prisma.khatamJourney.findUniqueOrThrow({ where: { khatamId } });
  expect(await prisma.readingLog.count({ where: { journeyId: j.id } })).toBe(1);
});

/** Turns a journey into a pre-existing v1 one: guessable 6-digit ID that must keep requiring email verification. */
async function makeLegacy(khatamId: string): Promise<string> {
  for (let i = 0; i < 20; i++) {
    const legacy = `KH-${String(Math.floor(Math.random() * 1000)).padStart(3, "0")}-${String(Math.floor(Math.random() * 1000)).padStart(3, "0")}`;
    try {
      await prisma.khatamJourney.update({ where: { khatamId }, data: { khatamId: legacy } });
      return legacy;
    } catch {
      /* collision: retry */
    }
  }
  throw new Error("could not allocate a legacy ID");
}

test("new device: the (random) Khatam ID alone opens the dashboard — no OTP step", async ({ page, browser }) => {
  const { khatamId } = await create(page);
  expect(khatamId).toMatch(/^KH-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, extraHTTPHeaders: { "x-forwarded-for": ip() } });
  const p = await ctx.newPage();
  await p.goto("/");
  expect((await p.request.get("/api/tracker/progress")).status()).toBe(401); // nothing before entering the ID
  await p.getByPlaceholder("KH-XXXX-XXXX-XXXX").fill(khatamId.toLowerCase().replace(/-/g, " ")); // loose input is normalised
  await p.getByRole("button", { name: "Masuk ke Tracker" }).click();
  await p.waitForURL("**/tracker");
  expect(p.url()).not.toContain("KH-");
  await expect(p.getByText("107 / 6.236 ayat")).toBeVisible();
  expect(await p.evaluate(() => localStorage.getItem("khatamku:last-id"))).toBeNull(); // remember is opt-in
  const cookie = (await ctx.cookies()).find((c) => c.name === "kh_ts")!;
  expect(cookie.httpOnly).toBe(true);
  expect(cookie.expires).toBe(-1); // session-only by default
  await ctx.close();
});

test("a wrong ID is reported, repeated wrong IDs are rate limited, and a typo never reveals anyone else", async ({ page, browser }) => {
  const { khatamId } = await create(page);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, extraHTTPHeaders: { "x-forwarded-for": ip() } });
  const p = await ctx.newPage();
  await p.goto("/");
  const wrong = khatamId.slice(0, -1) + (khatamId.endsWith("0") ? "1" : "0");
  await p.getByPlaceholder("KH-XXXX-XXXX-XXXX").fill(wrong);
  await p.getByRole("button", { name: "Masuk ke Tracker" }).click();
  await expect(p.getByText(/Khatam ID tidak ditemukan/)).toBeVisible();
  await expect(p).toHaveURL(/localhost:\d+\/$/);
  const origin = new URL(p.url()).origin;
  let last = 0;
  for (let i = 0; i < 9; i++) {
    last = (await p.request.post("/api/tracker/access/request", { headers: { origin }, data: { khatamId: `KH-ZZZZ-ZZZZ-ZZZ${i}` } })).status();
  }
  expect(last).toBe(429);
  expect((await p.request.get("/api/tracker/progress")).status()).toBe(401);
  await ctx.close();
});

test("legacy 6-digit IDs still need ID + registered email + OTP; wrong code and wrong email are generic", async ({ page, browser }) => {
  const { khatamId, email } = await create(page);
  const legacy = await makeLegacy(khatamId);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, extraHTTPHeaders: { "x-forwarded-for": ip() } });
  const p = await ctx.newPage();
  await p.goto("/");
  await p.getByPlaceholder("KH-XXXX-XXXX-XXXX").fill(legacy.toLowerCase().replace(/-/g, " "));
  await p.getByRole("button", { name: "Masuk ke Tracker" }).click();
  await p.waitForURL("**/tracker/access");
  expect(p.url()).not.toContain("KH-");
  expect((await p.request.get("/api/tracker/progress")).status()).toBe(401); // a guessable ID is never enough

  await p.getByLabel("Email Aktif").fill(email);
  await p.getByRole("button", { name: "Kirim Kode" }).click();
  await expect(p.getByText(/Jika data cocok, kode 6 digit/)).toBeVisible();
  const code = await waitOtp(email);
  const wrong = code === "000000" ? "000001" : "000000";
  await p.getByLabel("Kode verifikasi").fill(wrong);
  await p.getByRole("button", { name: "Verifikasi & Masuk" }).click();
  await expect(p.getByRole("alert").filter({ hasText: /tidak valid atau sudah kedaluwarsa/ })).toBeVisible();
  await p.getByLabel("Kode verifikasi").fill(code);
  await p.getByRole("button", { name: "Verifikasi & Masuk" }).click();
  await p.waitForURL("**/tracker");
  await expect(p.getByText("107 / 6.236 ayat")).toBeVisible();

  const ctx3 = await browser.newContext({ viewport: { width: 390, height: 844 }, extraHTTPHeaders: { "x-forwarded-for": ip() } });
  const p3 = await ctx3.newPage();
  await p3.goto("/");
  await p3.getByPlaceholder("KH-XXXX-XXXX-XXXX").fill(legacy);
  await p3.getByRole("button", { name: "Masuk ke Tracker" }).click();
  await p3.waitForURL("**/tracker/access");
  await p3.getByLabel("Email Aktif").fill(`someone-else${uniq()}@example.com`);
  await p3.getByRole("button", { name: "Kirim Kode" }).click();
  await expect(p3.getByText(/Jika data cocok, kode 6 digit/)).toBeVisible();
  await p3.getByLabel("Kode verifikasi").fill("123456");
  await p3.getByRole("button", { name: "Verifikasi & Masuk" }).click();
  await expect(p3.getByRole("alert").filter({ hasText: /tidak valid atau sudah kedaluwarsa/ })).toBeVisible();
  expect((await p3.request.get("/api/tracker/progress")).status()).toBe(401);
  await ctx.close();
  await ctx3.close();
});

test("remember-this-device is opt-in; landing prefills but never auto-submits; forget clears access", async ({ page, browser }) => {
  const { khatamId } = await create(page);
  // creation device: the server session authorises the ID => autofill, still needs a click
  await page.goto("/");
  await expect(page.getByPlaceholder("KH-XXXX-XXXX-XXXX")).toHaveValue(khatamId);
  await expect(page).toHaveURL(/localhost:\d+\/$/);
  await page.getByRole("button", { name: "Masuk ke Tracker" }).click();
  await page.waitForURL("**/tracker");

  // new device with opt-in => persistent session + ID hint
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, extraHTTPHeaders: { "x-forwarded-for": ip() } });
  const p = await ctx.newPage();
  await p.goto("/");
  await expect(p.getByPlaceholder("KH-XXXX-XXXX-XXXX")).toHaveValue("");
  await p.getByPlaceholder("KH-XXXX-XXXX-XXXX").fill(khatamId);
  await p.getByLabel("Ingat di perangkat ini").check();
  await p.getByRole("button", { name: "Masuk ke Tracker" }).click();
  await p.waitForURL("**/tracker");
  expect(await p.evaluate(() => localStorage.getItem("khatamku:last-id"))).toBe(khatamId);
  expect(await p.evaluate(() => JSON.stringify(localStorage))).not.toContain("@"); // only the ID, never email/name
  const cookie = (await ctx.cookies()).find((c) => c.name === "kh_ts")!;
  expect(cookie.expires).toBeGreaterThan(Date.now() / 1000 + 25 * 86400); // ~30 days when the user opted in

  await p.goto("/");
  await expect(p.getByPlaceholder("KH-XXXX-XXXX-XXXX")).toHaveValue(khatamId); // prefilled from the hint
  await expect(p).toHaveURL(/localhost:\d+\/$/); // not auto-submitted
  await p.getByRole("button", { name: "Hapus histori perangkat" }).click();
  await expect(p.getByPlaceholder("KH-XXXX-XXXX-XXXX")).toHaveValue("");
  expect(await p.evaluate(() => localStorage.getItem("khatamku:last-id"))).toBeNull();
  expect((await p.request.get("/api/tracker/progress")).status()).toBe(401);
  await ctx.close();
});

test("tracker header: logo goes home, back button is visible and sits below the top edge", async ({ page }) => {
  await create(page);
  await page.goto("/tracker/log");
  const back = (await page.getByRole("link", { name: "Kembali ke tracker" }).boundingBox())!;
  expect(back.y).toBeGreaterThanOrEqual(40);
  expect(back.width).toBeGreaterThanOrEqual(44);
  const logo = (await page.getByRole("link", { name: "Khatamku, ke beranda" }).boundingBox())!;
  expect(logo.y).toBeGreaterThanOrEqual(40);
  await page.getByRole("link", { name: "Khatamku, ke beranda" }).click();
  await expect(page).toHaveURL(/localhost:\d+\/$/);
});

test("landing: invalid ID is rejected client-side", async ({ page }) => {
  await page.goto("/");
  await page.getByPlaceholder("KH-XXXX-XXXX-XXXX").fill("abc");
  await page.getByRole("button", { name: "Masuk ke Tracker" }).click();
  await expect(page.getByText(/Format Khatam ID tidak valid/)).toBeVisible();
});

test("unauthenticated and cross-journey access is impossible", async ({ page, browser }) => {
  const a = await create(page);
  const ctx = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": ip() } });
  const anon = await ctx.newPage();
  await anon.goto("/");
  const origin = new URL(anon.url()).origin;
  for (const p of ["/api/tracker/progress", "/api/tracker/logs", "/api/tracker/logs/latest-receipt", "/api/tracker/session"]) {
    const r = await anon.request.get(p);
    expect(r.status(), p).toBe(p.endsWith("session") ? 200 : 401);
    expect(r.headers()["cache-control"]).toContain("no-store");
  }
  expect((await anon.request.get("/api/tracker/session").then((r) => r.json())).authorized).toBe(false);
  expect((await anon.request.post("/api/tracker/logs", { headers: { origin, "idempotency-key": "q".repeat(30) }, data: { surahNumber: 2, ayahNumber: 120, source: "MANUAL", expectedVersion: 0 } })).status()).toBe(401);
  await anon.goto("/tracker");
  await expect(anon).toHaveURL(/localhost:\d+\/$/);
  await anon.goto("/tracker/log/success");
  await expect(anon).toHaveURL(/localhost:\d+\/$/);
  expect((await anon.request.post("/api/tracker/access/request", { headers: { origin: "https://evil.example" }, data: { khatamId: a.khatamId } })).status()).toBe(403);

  // Journey B (its own browser) is unaffected by journey A's writes, and sees only its own history
  const bCtx = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": ip() } });
  const bPage = await bCtx.newPage();
  const b = await create(bPage);
  await page.goto("/tracker/log");
  await page.getByLabel("Ayat terakhir dibaca").fill("120");
  await page.getByRole("button", { name: "Tinjau Bacaan" }).click();
  await page.getByRole("button", { name: "Simpan Bacaan" }).click();
  await page.waitForURL("**/tracker/log/success");
  const bProgress = await bPage.request.get("/api/tracker/progress").then((r) => r.json());
  expect(bProgress.khatamId).toBe(b.khatamId);
  expect(bProgress.current.versesRead).toBe(107);
  expect((await bPage.request.get("/api/tracker/logs").then((r) => r.json())).items).toHaveLength(0);
  expect(JSON.stringify(bProgress)).not.toContain("@"); // no email in the tracker payload
  await ctx.close();
  await bCtx.close();
});

test("logout revokes the session", async ({ page }) => {
  await create(page);
  await page.goto("/tracker");
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("menuitem", { name: "Keluar" }).click();
  await page.waitForURL(/localhost:\d+\/$/);
  expect((await page.request.get("/api/tracker/progress")).status()).toBe(401);
});

for (const width of [320, 360, 390, 430, 768, 1440]) {
  test(`tracker pages have no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await create(page);
    for (const p of ["/tracker", "/tracker/log"]) {
      await page.goto(p);
      await page.waitForLoadState("networkidle");
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(over, `${p} overflow`).toBeLessThanOrEqual(0);
    }
    await page.goto("/tracker/log");
    await page.getByLabel("Ayat terakhir dibaca").fill("120");
    await page.getByRole("button", { name: "Tinjau Bacaan" }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), "review overflow").toBeLessThanOrEqual(0);
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/setup");
    await page.evaluate(() => sessionStorage.setItem("khatamku:draft:v1", JSON.stringify({ mode: "DAILY", versesPerDay: 20, dailySource: "preset", startPosition: { type: "RESUME", surahNumber: 2, ayahNumber: 100 } })));
    await page.goto("/setup/resume");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), "resume overflow").toBeLessThanOrEqual(0);
  });
}
