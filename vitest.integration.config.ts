import { defineConfig } from "vitest/config";
import path from "node:path";

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgresql://khatamku:khatamku@localhost:5432/khatamku_test";
process.env.SESSION_SECRET = "test-secret-test-secret-test-secret";
process.env.EMAIL_PROVIDER = "dev";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: {
    environment: "node",
    include: ["tests/integration/**/*.test.ts"],
    globalSetup: ["tests/integration/global-setup.ts"],
    fileParallelism: false,
    testTimeout: 30000,
  },
});
