"use server";

import { revalidatePath, updateTag } from "next/cache";
import { requireAdmin } from "@/lib/auth/admin";
import { TAGS } from "@/lib/data/types";
import { parseFaqForm } from "@/lib/content/schema";

export type ContentFormState =
  | { ok: true; message?: string }
  | { ok: false; message: string; fields?: Record<string, string> }
  | null;

const fail = (message: string) => ({ ok: false as const, message });
const refresh = () => revalidatePath("/admin/faqs");

function invalid(error: { issues: { path: PropertyKey[]; message: string }[] }) {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "");
    if (key && !fields[key]) fields[key] = issue.message;
  }
  return { ok: false as const, message: "입력값을 확인해 주세요.", fields };
}

/**
 * Admin FAQ mutations. Each action re-checks the session and runs as the signed-in
 * user, so RLS decides what changes; checks here only turn refusals into readable
 * messages. Demo copies never reach the public site, so only non-demo changes
 * invalidate the public cache tag.
 */
export async function createFaq(_prev: ContentFormState, formData: FormData): Promise<ContentFormState> {
  const { supabase, profile } = await requireAdmin();
  const parsed = parseFaqForm(formData);
  if (!parsed.success) return invalid(parsed.error);
  const { data, error } = await supabase.from("faqs").insert(parsed.data).select("id, is_demo").single();
  if (error || !data) {
    if (error?.code === "42501" && profile.role === "demo") {
      return fail("데모 FAQ는 20개까지 둘 수 있습니다. 매일 03:00에 초기화됩니다.");
    }
    return fail("저장하지 못했습니다.");
  }
  if (!data.is_demo) updateTag(TAGS.faqs);
  refresh();
  return { ok: true };
}

export async function updateFaq(id: number, _prev: ContentFormState, formData: FormData): Promise<ContentFormState> {
  const { supabase } = await requireAdmin();
  const parsed = parseFaqForm(formData);
  if (!parsed.success) return invalid(parsed.error);
  const { data, error } = await supabase.from("faqs").update(parsed.data).eq("id", id).select("id, is_demo");
  if (error || !data?.length) return fail("저장하지 못했습니다.");
  if (!data[0].is_demo) updateTag(TAGS.faqs);
  refresh();
  return { ok: true };
}

// Same (id, formData) shape as the other actions so the client binds them uniformly.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function deleteFaq(id: number, _formData: FormData): Promise<ContentFormState> {
  const { supabase, profile } = await requireAdmin();
  // RLS turns a forbidden delete into "0 rows", not an error.
  const { data, error } = await supabase.from("faqs").delete().eq("id", id).select("id, is_demo");
  if (error) return fail("저장하지 못했습니다.");
  if (!data?.length) {
    if (profile.role === "staff") return fail("삭제 권한이 없습니다 (DB 권한으로 차단됨)");
    return fail("저장하지 못했습니다.");
  }
  if (!data[0].is_demo) updateTag(TAGS.faqs);
  refresh();
  return { ok: true };
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function moveFaq(id: number, direction: "up" | "down", _formData: FormData): Promise<ContentFormState> {
  const { supabase, profile } = await requireAdmin();
  const { data, error } = await supabase.rpc("move_faq", { p_id: id, p_direction: direction });
  if (error || data !== true) return fail("순서를 바꿀 수 없습니다.");
  if (profile.role !== "demo") updateTag(TAGS.faqs);
  refresh();
  return { ok: true };
}
