import { defineConfig } from "@playwright/test";

const TEST_DB = process.env.TEST_DATABASE_URL ?? "postgresql://khatamku:khatamku@localhost:5432/khatamku_test";
const PORT = 3100;

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 45_000,
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    // Set PW_CHROMIUM_PATH when the preinstalled browser does not match the Playwright version.
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
  },
  webServer: {
    // Requires `npm run build` first. Uses the isolated test DB and the dev (NOT SENT) email adapter.
    command: `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      DATABASE_URL: TEST_DB,
      EMAIL_PROVIDER: "dev",
      DEV_EMAIL_ALLOW_SECRETS: "1", // test-only: lets the dev adapter write OTP codes so e2e can read them
      SESSION_SECRET: "e2e-secret-e2e-secret-e2e-secret-1",
      CRON_SECRET: "e2e-cron",
      APP_URL: `http://localhost:${PORT}`,
    },
  },
});
