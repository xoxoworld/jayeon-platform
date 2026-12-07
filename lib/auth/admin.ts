import { cache } from "react";
import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSessionClient } from "@/lib/supabase/server";

export type AdminRole = "owner" | "staff" | "demo";
export type AdminProfile = { id: string; name: string; role: AdminRole };

/**
 * Data-access gate for every admin page and Server Action: a verified session
 * (getClaims validates the JWT) plus a profile row. proxy.ts only redirects
 * optimistically; this is the real check, and RLS is the final one.
 * Cached per request, so the layout and the page share one lookup.
 */
export const requireAdmin = cache(async (): Promise<{ supabase: SupabaseClient; profile: AdminProfile }> => {
  const supabase = await createSessionClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/admin/login");

  const { data: profile } = await supabase.from("profiles").select("id, name, role").eq("id", userId).maybeSingle();
  if (!profile) {
    await supabase.auth.signOut({ scope: "local" });
    redirect("/admin/login?error=no_profile");
  }
  return { supabase, profile: profile as AdminProfile };
});
