import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

// Test-only values such as FORBIDDEN_STRINGS (never committed).
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const PORT = Number(process.env.PORT ?? 3100);

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npm run start -- -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    // Every local request shares one IP bucket: lift the per-IP limit so repeated runs don't hit 429.
    env: { RATE_LIMIT_WINDOW_MAX: "1000" },
    timeout: 120_000,
  },
});
