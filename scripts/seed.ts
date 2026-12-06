/**
 * Seeds demo content from supabase/seed/*.json and uploads portfolio images
 * from public/images/portfolio to the `portfolio` bucket. Idempotent: rows with
 * is_seed=true are replaced; categories and site_stats are upserted; images
 * that already exist in storage are skipped.
 *
 * Usage: npm run seed   (needs NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY)
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { mapWorks, type LegacyWork } from "../lib/seed/mapWorks";

const SEED_DIR = path.join(process.cwd(), "supabase/seed");
const IMAGE_DIR = path.join(process.cwd(), "public/images/portfolio");
const BUCKET = "portfolio";

const readJson = <T>(name: string): T => JSON.parse(readFileSync(path.join(SEED_DIR, name), "utf8")) as T;

function check<T>(result: { data: T; error: { message: string } | null }, what: string): T {
  if (result.error) throw new Error(`${what}: ${result.error.message}`);
  return result.data;
}

export async function seedDatabase(client: SupabaseClient) {
  const categories = readJson<{ slug: string; label: string; sort_order: number }[]>("categories.json");
  check(await client.from("categories").upsert(categories), "upsert categories");

  check(await client.from("site_stats").upsert(readJson<Record<string, unknown>[]>("stats.json")), "upsert site_stats");

  const { rows, images } = mapWorks(readJson<LegacyWork[]>("works.json"), categories.map((c) => c.slug));
  check(await client.from("works").delete().eq("is_seed", true), "clear seed works");
  const inserted = check(
    await client.from("works").insert(rows).select("id, legacy_id"),
    "insert works",
  ) as { id: number; legacy_id: number }[];
  const idByLegacy = new Map(inserted.map((w) => [w.legacy_id, w.id]));
  check(
    await client.from("work_images").insert(
      images.map(({ legacy_id, ...img }) => ({ ...img, work_id: idByLegacy.get(legacy_id)! })),
    ),
    "insert work_images",
  );

  const faqs = readJson<{ question: string; answer: string }[]>("faqs.json");
  check(await client.from("faqs").delete().eq("is_seed", true), "clear seed faqs");
  check(
    await client
      .from("faqs")
      .insert(faqs.map((f, i) => ({ ...f, sort_order: i, is_published: true, is_seed: true }))),
    "insert faqs",
  );

  return { categories: categories.length, works: rows.length, faqs: faqs.length };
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
