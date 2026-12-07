/**
 * Demo reset, run by .github/workflows/reset.yml.
 *   npm run reset                       → seed inquiries back to seed state, purge
 *                                         public inquiries older than 7 days, restore accounts
 *   npm run reset -- --credentials-only → only restore the demo account's email/password
 * Needs NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, OWNER_* and DEMO_*.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { accountsFromEnv, ensureAccount } from "../lib/seed/accounts";

const INQUIRIES_FILE = path.join(process.cwd(), "supabase/seed/inquiries.json");

export async function restoreDemoCredentials(client: SupabaseClient): Promise<void> {
  await ensureAccount(client, accountsFromEnv().demo);
}

export async function resetDemo(client: SupabaseClient): Promise<{ inquiries: number }> {
  const accounts = accountsFromEnv();
  const ownerId = await ensureAccount(client, accounts.owner);
  await ensureAccount(client, accounts.demo);
  const inquiries = JSON.parse(readFileSync(INQUIRIES_FILE, "utf8")) as unknown[];
  const { error } = await client.rpc("reset_demo_data", { p_inquiries: inquiries, p_owner: ownerId });
  if (error) throw new Error(`reset_demo_data: ${error.message}`);
  return { inquiries: inquiries.length };
}

async function main() {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required");
  const client = createClient(url, key, { auth: { persistSession: false } });
  if (process.argv.includes("--credentials-only")) {
    await restoreDemoCredentials(client);
    console.log("demo credentials restored");
  } else {
    console.log("reset:", await resetDemo(client));
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename ?? "")) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
