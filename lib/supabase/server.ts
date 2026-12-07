import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { connection } from "next/server";

function env() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY are not set");
  return { url, key };
}

/**
 * Per-request client bound to the admin's session cookie (anon key + user JWT),
 * so every query runs under RLS as that user. Never use inside "use cache".
 */
export async function createSessionClient(): Promise<SupabaseClient> {
  // Admin data is per request and never prefetched: stop prerendering here
  // (auth-js reads Date.now(), which the runtime prefetch pass rejects).
  await connection();
  const cookieStore = await cookies();
  const { url, key } = env();
  return createServerClient(url, key, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (toSet) => {
        try {
          for (const { name, value, options } of toSet) cookieStore.set(name, value, options);
        } catch {
          // Server Components cannot set cookies; proxy.ts refreshes the session instead.
        }
      },
    },
  });
}

export const supabaseEnv = env;
