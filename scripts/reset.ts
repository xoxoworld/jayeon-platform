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

const PAGE = 1000;
const STALE_UPLOAD_MS = 24 * 3600 * 1000;

type Entry = { name: string; id: string | null; created_at?: string | null };

/** Lists every entry under a prefix (the Storage list API is paged and non-recursive). */
async function listAll(client: SupabaseClient, bucket: string, prefix: string): Promise<Entry[]> {
  const all: Entry[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await client.storage.from(bucket).list(prefix, { limit: PAGE, offset });
    if (error) throw new Error(`list ${bucket}/${prefix}: ${error.message}`);
    all.push(...(data as Entry[]));
    if (data.length < PAGE) return all;
  }
}

async function removeAll(client: SupabaseClient, bucket: string, paths: string[]): Promise<number> {
  for (let i = 0; i < paths.length; i += PAGE) {
    const { error } = await client.storage.from(bucket).remove(paths.slice(i, i + PAGE));
    if (error) throw new Error(`remove ${bucket}: ${error.message}`);
  }
  return paths.length;
}

/** Files (not folders) under prefix, recursively. */
async function listFiles(client: SupabaseClient, bucket: string, prefix: string): Promise<Entry[]> {
  const out: Entry[] = [];
  for (const e of await listAll(client, bucket, prefix)) {
    if (e.id) out.push({ ...e, name: `${prefix}/${e.name}` });
    else out.push(...(await listFiles(client, bucket, `${prefix}/${e.name}`)));
  }
  return out;
}

/**
 * Storage half of the nightly reset: empties portfolio-demo, deletes uploads older
 * than 24h, and deletes portfolio works/<id>/ folders whose work no longer exists.
 * Seed files (works/<legacy>.webp) are plain files, not folders, so they are kept.
 */
export async function cleanupStorage(
  client: SupabaseClient,
  now = new Date(),
): Promise<{ demo: number; uploads: number; orphans: number }> {
  const demo = await removeAll(
    client,
    "portfolio-demo",
    (await listFiles(client, "portfolio-demo", "works")).map((f) => f.name),
  );

  const cutoff = now.getTime() - STALE_UPLOAD_MS;
  const stale: string[] = [];
  for (const folder of (await listAll(client, "uploads", "")).filter((e) => !e.id)) {
    for (const f of await listAll(client, "uploads", folder.name)) {
      if (f.id && f.created_at && new Date(f.created_at).getTime() < cutoff) stale.push(`${folder.name}/${f.name}`);
    }
  }
  const uploads = await removeAll(client, "uploads", stale);

  const folders = (await listAll(client, "portfolio", "works")).filter((e) => !e.id && /^[0-9]+$/.test(e.name));
  const orphanPaths: string[] = [];
  if (folders.length) {
    const { data, error } = await client
      .from("works")
      .select("id")
      .in("id", folders.map((f) => Number(f.name)));
    if (error) throw new Error(`orphan lookup: ${error.message}`);
    const live = new Set((data ?? []).map((r) => String(r.id)));
    for (const f of folders.filter((f) => !live.has(f.name))) {
      orphanPaths.push(...(await listFiles(client, "portfolio", `works/${f.name}`)).map((e) => e.name));
    }
  }
  const orphans = await removeAll(client, "portfolio", orphanPaths);

  return { demo, uploads, orphans };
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
    console.log("storage:", await cleanupStorage(client));
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename ?? "")) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
