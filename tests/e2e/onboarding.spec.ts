import { expect, test, type Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient({
  datasources: { db: { url: process.env.TEST_DATABASE_URL ?? "postgresql://khatamku:khatamku@localhost:5432/khatamku_test" } },
});

let n = 0;
const uniq = () => `${Date.now()}${++n}`;

test.use({ viewport: { width: 390, height: 844 } });
test.beforeEach(async ({ context }) => {
  // Distinct client IP per test so durable rate limits don't couple tests together.
  await context.setExtraHTTPHeaders({ "x-forwarded-for": `10.${n % 250}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` });
});
test.afterAll(async () => {
  await prisma.$disconnect();
});

async function pickDate(page: Page, field: RegExp, dayLabel?: RegExp) {
  await page.getByRole("button", { name: field }).click();
  const dlg = page.locator("dialog[open]");
  await dlg.locator("button[aria-pressed]:not([disabled])").nth(dayLabel ? 3 : 0).click();
  await dlg.getByRole("button", { name: "Pilih", exact: true }).click();
}

async function dateFlow(page: Page, email: string) {
  await page.goto("/setup");
  await page.getByText("Tanggal Khatam").click();
  await page.getByRole("button", { name: /Lanjut Atur Tanggal/ }).click();
  await pickDate(page, /Tanggal Mulai/);
  await page.getByRole("button", { name: "1 Tahun" }).click();
  await page.getByRole("button", { name: "Lanjutkan" }).click(); // step 2 -> step 3
  await expect(page.getByText("Langkah 3 dari 3")).toBeVisible();
  await page.getByRole("button", { name: "Lanjutkan" }).click(); // default: mulai dari awal
  await page.getByLabel("Email Aktif").fill(email);
}

test("landing CTAs open setup", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Khatam Qur’an adalah perjalanan, bukan perlombaan");
  await page.getByRole("link", { name: "Atur Target Khatam" }).first().click();
  await expect(page).toHaveURL(/\/setup$/);
});

test("mode cards: CTA disabled until selected, labels per mode, redirects when mode missing", async ({ page }) => {
  await page.goto("/setup");
  const cta = page.getByRole("button", { name: /Lanjut Atur/ });
  await expect(cta).toBeDisabled();
  await page.getByText("Bacaan Harian").click();
  await expect(cta).toHaveText(/Lanjut Atur Target Bacaan/);
  await page.getByText("Tanggal Khatam").click();
  await expect(cta).toHaveText(/Lanjut Atur Tanggal/);
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(1);
  await page.goto("/setup/date"); // draft persists in sessionStorage
  await expect(page).toHaveURL(/setup\/date/);
  await page.evaluate(() => sessionStorage.clear());
  for (const path of ["/setup/identity", "/setup/resume", "/setup/date", "/setup/daily"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/setup$/); // missing/invalid draft redirects safely
  }
});

test("date flow: calculation, persistence, success page, reload, other browser cannot read", async ({ page, browser }) => {
  const email = `date${uniq()}@example.com`;
  await dateFlow(page, email);
  await page.getByRole("button", { name: "Lanjutkan" }).click();
  await page.waitForURL("**/setup/success");
  const id = (await page.getByTestId("khatam-id").innerText()).trim();
  expect(id).toMatch(/^KH-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/);
  await expect(page.getByText(email)).toBeVisible();
  await expect(page.getByText("Hamba Allah").first()).toBeVisible();
  await expect(page.getByText(/email TIDAK dikirim sungguhan/)).toBeVisible(); // dev adapter is honest
  await expect(page.getByRole("link", { name: "Mulai Tracking" })).toBeVisible(); // enabled: opens the tracker

  const row = await prisma.khatamJourney.findUniqueOrThrow({ where: { khatamId: id }, include: { outbox: true } });
  expect(row.email).toBe(email);
  expect(row.outbox).toHaveLength(1);
  expect(row.versesPerDay).toBeGreaterThan(0);

  await page.reload();
  await expect(page.getByTestId("khatam-id")).toHaveText(id);

  // Another browser: no receipt, guessed ID gives nothing.
  const ctx2 = await browser.newContext();
  const p2 = await ctx2.newPage();
  await p2.goto("/");
  const res = await p2.request.get("/api/khatam/receipt");
  expect(res.status()).toBe(401);
  await p2.goto("/setup/success");
  await expect(p2).toHaveURL(/localhost:\d+\/$/);
  await ctx2.close();
});

test("daily flow: presets, custom validation, estimate", async ({ page }) => {
  await page.goto("/setup");
  await page.getByText("Bacaan Harian").click();
  await page.getByRole("button", { name: /Lanjut Atur Target Bacaan/ }).click();
  const start = page.getByRole("button", { name: "Lanjutkan" });
  await expect(start).toBeDisabled();
  await page.getByRole("radio", { name: /15 Ayat/ }).click();
  await expect(page.getByText(/khatam dalam 416 hari/)).toBeVisible();
  await page.getByRole("button", { name: "Tentukan ayat sendiri" }).click();
  await page.getByLabel("Jumlah ayat per hari").fill("7000");
  await expect(page.getByText(/angka bulat antara 1 dan/)).toBeVisible();
  await expect(start).toBeDisabled();
  await page.getByLabel("Jumlah ayat per hari").fill("20");
  await expect(page.getByText(/khatam dalam 312 hari/)).toBeVisible();
  await page.getByRole("radio", { name: /10 Ayat/ }).click();
  await expect(page.getByLabel("Jumlah ayat per hari")).toBeHidden();
  await expect(page.getByText(/khatam dalam 624 hari/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/khatam dalam 624 hari/)).toBeVisible(); // draft survives refresh
});

test("identity: default name, custom name, invalid email blocked, explainer shows sample only", async ({ page }) => {
  await dateFlow(page, "bad");
  const submit = page.getByRole("button", { name: "Lanjutkan" });
  await expect(submit).toBeDisabled();
  await expect(page.getByLabel("Nama (Opsional)")).toHaveValue("Hamba Allah");
  await page.getByRole("button", { name: "Apa itu Khatam ID?" }).click();
  await expect(page.locator("dialog[open]")).toContainText("KH-7QX4-M2PD-9TRB");
  await expect(page.locator("dialog[open]")).toContainText("Contoh");
  await page.getByRole("button", { name: "Mengerti" }).click();
  await page.getByRole("switch").click();
  await page.getByLabel("Nama (Opsional)").fill("Sari");
  await page.getByLabel("Email Aktif").fill(`custom${uniq()}@example.com`);
  await submit.click();
  await page.waitForURL("**/setup/success");
  await expect(page.getByText("Sari")).toBeVisible();
});

test("server failure keeps inputs, shows error, retry creates exactly one journey", async ({ page }) => {
  const email = `fail${uniq()}@example.com`;
  await dateFlow(page, email);
  await page.route("**/api/khatam", (route) => (route.request().method() === "POST" ? route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: { message: "Terjadi gangguan pada server." } }) }) : route.continue()));
  await page.getByRole("button", { name: "Lanjutkan" }).click();
  await expect(page.getByTestId("form-error")).toContainText("gangguan");
  await expect(page).toHaveURL(/identity/);
  await expect(page.getByLabel("Email Aktif")).toHaveValue(email);
  await page.unroute("**/api/khatam");
  await page.getByRole("button", { name: "Lanjutkan" }).click();
  await page.waitForURL("**/setup/success");
  expect(await prisma.khatamJourney.count({ where: { email } })).toBe(1);
});

test("double submit creates one journey", async ({ page }) => {
  const email = `dbl${uniq()}@example.com`;
  await dateFlow(page, email);
  const btn = page.getByRole("button", { name: "Lanjutkan" });
  await btn.dblclick();
  await page.waitForURL("**/setup/success");
  expect(await prisma.khatamJourney.count({ where: { email } })).toBe(1);
});

test("API: tampered payloads, missing origin/session and idempotency rules", async ({ page }) => {
  await page.goto("/");
  const origin = new URL(page.url()).origin;
  await page.request.post("/api/khatam/session", { headers: { origin } });
  const key = "k".repeat(30);
  const post = (data: unknown, headers: Record<string, string> = {}) =>
    page.request.post("/api/khatam", { data, headers: { origin, "idempotency-key": key + Math.random().toString(36).slice(2), ...headers } });

  expect((await post({ mode: "DAILY", versesPerDay: 10, durationDays: 1, useCustomName: false, email: "t@example.com" })).status()).toBe(400);
  expect((await post({ mode: "DAILY", versesPerDay: 0, useCustomName: false, email: "t@example.com" })).status()).toBe(400);
  expect((await post({ mode: "DATE", startDate: "2020-01-01", targetDate: "2030-01-01", useCustomName: false, email: "t@example.com" })).status()).toBe(400);
  expect((await post({ mode: "DAILY", versesPerDay: 10, useCustomName: false, email: "t@example.com" }, { origin: "https://evil.example" })).status()).toBe(403);
  expect((await post({ mode: "DAILY", versesPerDay: 10, useCustomName: false, email: "t@example.com" }, { "idempotency-key": "short" })).status()).toBe(400);

  const same = key + "same" + uniq();
  const body = { mode: "DAILY", versesPerDay: 10, useCustomName: false, email: `api${uniq()}@example.com` };
  const first = await post(body, { "idempotency-key": same });
  expect(first.status()).toBe(201);
  const replay = await post(body, { "idempotency-key": same });
  expect(replay.status()).toBe(200);
  expect((await replay.json()).khatamId).toBe((await first.json()).khatamId);
  expect((await post({ ...body, versesPerDay: 20 }, { "idempotency-key": same })).status()).toBe(409);

  // The worker endpoint requires its secret.
  expect((await page.request.post("/api/internal/email/process")).status()).toBe(401);
  expect((await page.request.post("/api/internal/email/process", { headers: { authorization: "Bearer e2e-cron" } })).status()).toBe(200);
});

for (const width of [320, 360, 390, 430, 768, 1440]) {
  test(`no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const path of ["/", "/setup"]) {
      await page.goto(path);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(over, `${path} overflow`).toBeLessThanOrEqual(0);
    }
    await dateFlow(page, "overflow@example.com");
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over, "identity overflow").toBeLessThanOrEqual(0);
  });
}

test("header: logo links home, X closes setup (draft kept), content clears the top edge", async ({ page }) => {
  await page.goto("/setup");
  const logo = page.getByRole("link", { name: "Khatamku, ke beranda" });
  const box = (await logo.boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(40); // pushed down, not touching the status bar area
  expect(box.height).toBeGreaterThanOrEqual(44 - 8);
  await page.getByText("Bacaan Harian").click();
  await page.getByRole("link", { name: /Tutup dan kembali ke beranda/ }).click();
  await expect(page).toHaveURL(/localhost:\d+\/$/);
  await page.getByRole("link", { name: "Atur Target Khatam" }).first().click();
  await expect(page.getByRole("radio", { name: /Bacaan Harian/ })).toBeChecked(); // draft survived the round trip
  await page.getByRole("button", { name: /Lanjut Atur Target Bacaan/ }).click();
  const backLink = page.getByRole("link", { name: "Kembali", exact: true });
  await expect(backLink).toBeVisible(); // back is in the header on step 2
  const back = (await backLink.boundingBox())!;
  expect(back.y).toBeGreaterThanOrEqual(40);
  expect(back.width).toBeGreaterThanOrEqual(44);
  await page.getByRole("link", { name: "Khatamku, ke beranda" }).click();
  await expect(page).toHaveURL(/localhost:\d+\/$/);
});
