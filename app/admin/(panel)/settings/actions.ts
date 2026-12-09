"use server";

import { revalidatePath, updateTag } from "next/cache";
import { requireAdmin } from "@/lib/auth/admin";
import { TAGS } from "@/lib/data/types";
import { parseSiteStatsForm } from "@/lib/content/schema";
import type { ContentFormState } from "../faqs/actions";

/** Saves all four numbers in one transaction (rpc); RLS/role checks live in the function. */
export async function saveSiteStats(_prev: ContentFormState, formData: FormData): Promise<ContentFormState> {
  const { supabase, profile } = await requireAdmin();
  const parsed = parseSiteStatsForm(formData);
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.slice(0, 2).join(".");
      if (key && !fields[key]) fields[key] = issue.message;
    }
    return { ok: false, message: "입력값을 확인해 주세요.", fields };
  }
  const { error } = await supabase.rpc("save_site_stats", { p_stats: parsed.data });
  if (error) return { ok: false, message: "저장하지 못했습니다." };
  if (profile.role !== "demo") updateTag(TAGS.siteStats);
  revalidatePath("/admin/settings");
  return { ok: true, message: "저장했습니다." };
}
