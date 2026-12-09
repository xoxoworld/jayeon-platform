import type { SupabaseClient } from "@supabase/supabase-js";
import type { StatKey } from "@/lib/content/schema";

export type AdminFaq = {
  id: number;
  question: string;
  answer: string;
  sort_order: number;
  is_published: boolean;
  is_demo: boolean;
};

export type AdminStat = {
  key: StatKey;
  label: string;
  value: number;
  suffix: string;
  is_demo: boolean;
};

/** Rows are scoped per role by RLS; no extra filtering here. */
export async function listAdminFaqs(
  supabase: SupabaseClient,
): Promise<AdminFaq[]> {
  const { data, error } = await supabase
    .from("faqs")
    .select("id, question, answer, sort_order, is_published, is_demo")
    .order("sort_order")
    .order("id");
  if (error) throw new Error(`list faqs: ${error.message}`);
  return (data ?? []) as AdminFaq[];
}

export async function listAdminStats(
  supabase: SupabaseClient,
): Promise<AdminStat[]> {
  const { data, error } = await supabase
    .from("site_stats")
    .select("key, label, value, suffix, is_demo")
    .order("sort_order");
  if (error) throw new Error(`list site stats: ${error.message}`);
  return (data ?? []) as AdminStat[];
}
