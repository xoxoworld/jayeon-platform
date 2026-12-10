/**
 * Seeds demo content from supabase/seed/*.json and uploads portfolio images
 * from public/images/portfolio to the `portfolio` bucket. Idempotent: rows with
 * is_seed=true are upserted by legacy_id in one transaction (reseed_public_content,
 * ids are kept), work details come from work-details.json, leftover
 * test fixtures are removed; categories and site_stats are upserted; images
 * that already exist in storage are skipped. Stage 2: also ensures the owner and
 * demo admin accounts and resets the seed inquiries (scripts/reset.ts).
 *
 * Note: reseed deletes the work_images rows of seed works, so admin-uploaded photos of seed
 * works lose their rows (files under works/<id>/ are not removed). Local/dev only: reseeding
 * production is forbidden (it also overwrites admin edits).
 *
 * Usage: npm run seed  (needs NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY + OWNER_* + DEMO_*)
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { mapWorks, type LegacyWork } from "../lib/seed/mapWorks";
import { parseWorkDetails, type WorkDetail } from "../lib/seed/workDetails";
import { cleanupFixtures } from "../lib/seed/fixtures";
import { cleanupStorage, resetDemo } from "./reset";

const SEED_DIR = path.join(process.cwd(), "supabase/seed");
const IMAGE_DIR = path.join(process.cwd(), "public/images/portfolio");
const BUCKET = "portfolio";

const readJson = <T>(name: string): T => JSON.parse(readFileSync(path.join(SEED_DIR, name), "utf8")) as T;

function check<T>(result: { data: T; error: { message: string } | null }, what: string): T {
  if (result.error) throw new Error(`${what}: ${result.error.message}`);
  return result.data;
}

/**
 * `input.works` replaces works.json (tests); its details default to none, since
 * work-details.json refers to the real seed list.
 */
export async function seedDatabase(
  client: SupabaseClient,
  input: { works?: LegacyWork[]; details?: WorkDetail[] } = {},
) {
  const categories = readJson<{ slug: string; label: string; sort_order: number }[]>("categories.json");
  check(await client.from("categories").upsert(categories), "upsert categories");

  check(await client.from("site_stats").upsert(readJson<Record<string, unknown>[]>("stats.json"), { onConflict: "key,is_demo" }), "upsert site_stats");

  const details = input.details ?? (input.works ? [] : parseWorkDetails(readJson<unknown>("work-details.json")));
  const { rows, images } = mapWorks(
    input.works ?? readJson<LegacyWork[]>("works.json"),
    categories.map((c) => c.slug),
    details,
  );
  const faqs = readJson<{ question: string; answer: string }[]>("faqs.json");
  // One transaction (see migration 20261213000002): a failure rolls back, the site never sees zero works.
  check(
    await client.rpc("reseed_public_content", { p_works: rows, p_images: images, p_faqs: faqs }),
    "reseed works, images and faqs",
  );
  await cleanupFixtures(client);
  const { inquiries } = await resetDemo(client);
  await cleanupStorage(client);
  check(await client.rpc("rebuild_demo_content"), "rebuild demo faqs and stats");

  return { categories: categories.length, works: rows.length, faqs: faqs.length, inquiries };
}

export async function uploadImages(client: SupabaseClient, dir = IMAGE_DIR) {
  const existing = new Set(
    (check(await client.storage.from(BUCKET).list("works", { limit: 1000 }), "list images") ?? []).map(
      (o) => o.name,
    ),
  );
  let uploaded = 0;
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".webp"))) {
    if (existing.has(file)) continue;
    check(
      await client.storage
        .from(BUCKET)
        .upload(`works/${file}`, readFileSync(path.join(dir, file)), { contentType: "image/webp", upsert: true }),
      `upload ${file}`,
    );
    uploaded++;
  }
  return { uploaded, skipped: existing.size };
}

async function main() {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required");
  const client = createClient(url, key, { auth: { persistSession: false } });
  console.log("db:", await seedDatabase(client));
  console.log("images:", await uploadImages(client));
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename ?? "")) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
