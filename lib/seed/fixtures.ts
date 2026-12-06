import type { SupabaseClient } from "@supabase/supabase-js";

/** Every row an automated test writes starts with this, so leftovers are findable. */
export const FIXTURE_PREFIX = "__test__";

/** Deletes test rows left behind by an interrupted integration run. Seed rows are never touched. */
export async function cleanupFixtures(client: SupabaseClient) {
  const works = await client.from("works").delete().eq("is_seed", false).like("title", `${FIXTURE_PREFIX}%`);
  if (works.error) throw new Error(`cleanup works: ${works.error.message}`);
  const faqs = await client.from("faqs").delete().eq("is_seed", false).like("question", `${FIXTURE_PREFIX}%`);
  if (faqs.error) throw new Error(`cleanup faqs: ${faqs.error.message}`);
}
