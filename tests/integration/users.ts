import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { FIXTURE_PREFIX } from "@/lib/seed/fixtures";
import { serviceClient } from "./helpers";

export type TestRole = "owner" | "staff" | "demo";

const options = { auth: { persistSession: false, autoRefreshToken: false } };

/**
 * Creates a throwaway auth user (email starts with FIXTURE_PREFIX, so
 * cleanupFixtures removes it) with an optional profile role, and returns an
 * anon-key client signed in as that user — RLS applies exactly as in the app.
 */
export async function createTestUser(
  role: TestRole | null,
  tag: string,
): Promise<{ id: string; email: string; client: SupabaseClient }> {
  const admin = serviceClient();
  const email = `${FIXTURE_PREFIX}${tag}-${role ?? "none"}-${Date.now()}@jayeon-platform.example`;
  const password = `pw-${crypto.randomUUID()}`;
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error) throw created.error;
  const id = created.data.user.id;
  if (role) {
    const profile = await admin.from("profiles").insert({ id, name: `${FIXTURE_PREFIX}${role}`, role });
    if (profile.error) throw profile.error;
  }
  const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, options);
  const signIn = await client.auth.signInWithPassword({ email, password });
  if (signIn.error) throw signIn.error;
  return { id, email, client };
}
