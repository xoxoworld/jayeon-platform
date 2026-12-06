import { existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { cleanupFixtures } from "../../lib/seed/fixtures";

/** Removes fixtures left by an interrupted earlier run, before and after this run. */
export default async function setup() {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });
  await cleanupFixtures(admin);
  return () => cleanupFixtures(admin);
}
