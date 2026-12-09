import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

// Test-only values such as FORBIDDEN_STRINGS (never committed).
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const PORT = Number(process.env.PORT ?? 3100);
// tests/e2e/admin-visits.spec.ts drives this fake through /__control on the same port.
const VISIT_API_PORT = 4100;
const VISIT_API_URL = `http://localhost:${VISIT_API_PORT}`;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure" },
  projects: [
    // portfolio.spec.ts counts public works, so the CMS specs (which publish and delete some) run after it.
    { name: "chromium", testIgnore: /admin-(works|content)\.spec\.ts/, use: { ...devices["Desktop Chrome"] } },
    {
      name: "works-cms",
      testMatch: /admin-(works|content)\.spec\.ts/,
      dependencies: ["chromium"],
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: [
    {
      // The admin visit pages call the API from the server, out of page.route's reach: serve a fake one.
      command: "node tests/e2e/fake-visit-api.mjs",
      url: `${VISIT_API_URL}/health`,
      reuseExistingServer: !process.env.CI,
      env: { FAKE_VISIT_API_PORT: String(VISIT_API_PORT) },
      timeout: 10_000,
    },
    {
      command: `npm run start -- -p ${PORT}`,
      url: `http://localhost:${PORT}`,
      reuseExistingServer: !process.env.CI,
      // Every local request shares one IP bucket: lift the per-IP limit so repeated runs don't hit 429.
      env: { RATE_LIMIT_WINDOW_MAX: "1000", VISIT_API_URL },
      timeout: 120_000,
    },
  ],
});
