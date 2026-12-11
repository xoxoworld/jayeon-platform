"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth/admin";
import { TAGS } from "@/lib/data/types";
import { parseWorkForm } from "@/lib/works/schema";
import { removeWorkImageFiles, type WorkBucket } from "@/lib/supabase/imageStore";

export type WorkFormState =
  | { ok: true }
  | { ok: false; message: string; fields?: Record<string, string> }
  | null;

const fail = (message: string) => ({ ok: false as const, message });
const refresh = () => revalidatePath("/admin/works", "layout");

function invalid(issues: { path: PropertyKey[]; message: string }[]): WorkFormState {
  const fields: Record<string, string> = {};
  for (const issue of issues) {
    const key = String(issue.path[0] ?? "");
    if (key && !fields[key]) fields[key] = issue.message;
  }
  return { ok: false, message: "입력값을 확인해 주세요.", fields };
}

/** An unknown region (FK) or a CHECK violation is bad input, not a server fault. */
function writeFailure(error: { code?: string }): WorkFormState {
  if (error.code === "23503") {
    return { ok: false, message: "입력값을 확인해 주세요.", fields: { region_code: "지역을 다시 선택해 주세요." } };
  }
  if (error.code === "23514") return fail("입력값을 확인해 주세요.");
  return fail("실적을 저장하지 못했습니다.");
}

/**
 * Admin mutations. Each action re-checks the session and runs as the signed-in
 * user, so RLS decides what changes; checks here only turn refusals (errors or
 * 0-row results) into readable messages. Demo works never reach the public site,
 * so only non-demo changes invalidate the public cache tag.
 */
export async function createWork(_prev: WorkFormState, formData: FormData): Promise<WorkFormState> {
  const { supabase } = await requireAdmin();
  const parsed = parseWorkForm(formData);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { data, error } = await supabase.from("works").insert(parsed.data).select("id, is_demo").single();
  if (error || !data) {
    if (error?.code === "42501") {
      return fail("데모 실적은 5개까지 만들 수 있습니다. 매일 03:00에 초기화됩니다.");
    }
    return writeFailure(error ?? {});
  }
  if (!data.is_demo) updateTag(TAGS.works);
  refresh();
  redirect(`/admin/works/${data.id}`);
}

export async function updateWork(id: number, _prev: WorkFormState, formData: FormData): Promise<WorkFormState> {
  const { supabase, profile } = await requireAdmin();
  const parsed = parseWorkForm(formData);
  if (!parsed.success) return invalid(parsed.error.issues);
  const { data, error } = await supabase.from("works").update(parsed.data).eq("id", id).select("id, is_demo");
  if (error) return writeFailure(error);
  if (!data?.length) {
    if (profile.role === "demo") {
      return fail("데모 계정은 직접 만든 실적만 수정할 수 있습니다 (DB 권한으로 차단됨)");
    }
    return fail("수정할 수 없는 실적입니다.");
  }
  if (!data[0].is_demo) updateTag(TAGS.works);
  refresh();
  return { ok: true };
}

type ImageRow = { path: string; thumb_path: string; storage_bucket: WorkBucket };

// Same (id, formData) shape as the other actions so the client binds them uniformly.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function deleteWork(id: number, _formData: FormData): Promise<{ ok: false; message: string }> {
  const { supabase, profile } = await requireAdmin();
  // Read the files first: the delete cascades the image rows away.
  const { data: existing } = await supabase
    .from("works")
    .select("is_demo, work_images(path, thumb_path, storage_bucket)")
    .eq("id", id)
    .maybeSingle();
  const images = ((existing as { work_images?: ImageRow[] } | null)?.work_images ?? []) as ImageRow[];

  // RLS turns a forbidden delete into "0 rows", not an error.
  const { data, error } = await supabase.from("works").delete().eq("id", id).select("id");
  if (error) return fail("삭제하지 못했습니다.");
  if (!data?.length) {
    if (profile.role === "staff") return fail("삭제 권한이 없습니다 (DB 권한으로 차단됨)");
    if (profile.role === "demo") {
      return fail("데모 계정은 직접 만든 실적만 삭제할 수 있습니다 (DB 권한으로 차단됨)");
    }
    return fail("이미 삭제되었거나 없는 실적입니다.");
  }

  const byBucket = new Map<WorkBucket, string[]>();
  for (const img of images) {
    const list = byBucket.get(img.storage_bucket) ?? [];
    list.push(img.path, img.thumb_path);
    byBucket.set(img.storage_bucket, list);
  }
  for (const [bucket, paths] of byBucket) await removeWorkImageFiles(bucket, paths);

  const wasDemo = (existing as { is_demo?: boolean } | null)?.is_demo === true;
  if (!wasDemo) updateTag(TAGS.works);
  refresh();
  redirect("/admin/works");
}
