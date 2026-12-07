import type { SupabaseClient } from "@supabase/supabase-js";

/** Every row an automated test writes starts with this, so leftovers are findable. */
export const FIXTURE_PREFIX = "__test__";

/** Deletes test rows left behind by an interrupted integration run. Seed rows are never touched. */
export async function cleanupFixtures(client: SupabaseClient) {
  const works = await client.from("works").delete().eq("is_seed", false).like("title", `${FIXTURE_PREFIX}%`);
  if (works.error) throw new Error(`cleanup works: ${works.error.message}`);
  const faqs = await client.from("faqs").delete().eq("is_seed", false).like("question", `${FIXTURE_PREFIX}%`);
  if (faqs.error) throw new Error(`cleanup faqs: ${faqs.error.message}`);
  const inquiries = await client.from("inquiries").delete().like("name", `${FIXTURE_PREFIX}%`);
  if (inquiries.error) throw new Error(`cleanup inquiries: ${inquiries.error.message}`);
  const limits = await client.from("rate_limits").delete().like("ip_hash", `${FIXTURE_PREFIX}%`);
  if (limits.error) throw new Error(`cleanup rate_limits: ${limits.error.message}`);
  await cleanupTestUsers(client);
}

/** Auth users created by tests (email starts with FIXTURE_PREFIX); profiles cascade. */
async function cleanupTestUsers(client: SupabaseClient) {
  const stale: string[] = [];
  for (let page = 1; ; page++) {
    const { data, error } = await client.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(`cleanup users: ${error.message}`);
    stale.push(...data.users.filter((u) => u.email?.startsWith(FIXTURE_PREFIX)).map((u) => u.id));
    if (data.users.length < 200) break;
  }
  for (const id of stale) {
    const del = await client.auth.admin.deleteUser(id);
    if (del.error) throw new Error(`cleanup user ${id}: ${del.error.message}`);
  }
}
