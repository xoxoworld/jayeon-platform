import { existsSync } from "node:fs";

const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);

/**
 * Integration tests create and delete rows, so they must never touch the live
 * project by accident. Hosted DBs need an explicit ALLOW_REMOTE_TEST_DB=1.
 */
export function assertLocalDb(url: string | undefined, env: Record<string, string | undefined>) {
  if (!url) throw new Error("NEXT_PUBLIC_SUPABASE_URL is not set. Run `npx supabase start` and `npm run env:test`.");
  if (LOCAL_HOSTS.has(new URL(url).hostname) || env.ALLOW_REMOTE_TEST_DB === "1") return;
  throw new Error(
    `${url} is not a local Supabase. Run \`npx supabase start\` and \`npm run env:test\`, ` +
      "or set ALLOW_REMOTE_TEST_DB=1 to test against it on purpose.",
  );
}

/**
 * Env for integration tests. Already-set vars win (CI exports them), then
 * .env.test.local (local Supabase, from `npm run env:test`), then .env.local
 * (owner/demo accounts, rate-limit salt). loadEnvFile never overwrites.
 */
export function loadTestEnv() {
  for (const file of [".env.test.local", ".env.local"]) {
    if (existsSync(file)) process.loadEnvFile(file);
  }
  assertLocalDb(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env);
}
