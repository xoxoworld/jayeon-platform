"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth/admin";
import { STATUS_CODES } from "@/lib/inquiries/constants";

export type ActionResult = { ok: true } | { ok: false; message: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DEMO_NOTE_MAX = 300;
const NOTE_MAX = 1000;

const fail = (message: string): ActionResult => ({ ok: false, message });
const refresh = () => revalidatePath("/admin", "layout");

/**
 * Admin mutations. Every action re-checks the session (requireAdmin) and runs
 * as the signed-in user, so RLS decides what actually changes; the checks here
 * only turn DB refusals into readable messages.
 */
export async function changeStatus(id: string, formData: FormData): Promise<ActionResult> {
  const { supabase, profile } = await requireAdmin();
  const status = String(formData.get("status") ?? "");
  if (!(STATUS_CODES as readonly string[]).includes(status)) return fail("알 수 없는 상태입니다.");
  // Only the status column: the DB trigger writes the history note.
  const { data, error } = await supabase.from("inquiries").update({ status }).eq("id", id).select("id");
  if (error) {
    // Each demo status change writes a history row; RLS stops demo once the shared quota is used up.
    if (error.code === "42501" && profile.role === "demo") {
      return fail("데모 변경 한도에 도달했습니다. 매일 03:00에 초기화됩니다.");
    }
    return fail("상태를 변경하지 못했습니다.");
  }
  if (!data?.length) return fail("변경할 수 없는 문의입니다.");
  refresh();
  return { ok: true };
}

export async function assign(id: string, formData: FormData): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const raw = String(formData.get("assignee_id") ?? "");
  if (raw && !UUID_RE.test(raw)) return fail("담당자를 다시 선택해 주세요.");
  const { data, error } = await supabase
    .from("inquiries")
    .update({ assignee_id: raw || null })
    .eq("id", id)
    .select("id");
  if (error) return fail("담당자를 지정하지 못했습니다.");
  if (!data?.length) return fail("변경할 수 없는 문의입니다.");
  refresh();
  return { ok: true };
}

export async function addNote(id: string, formData: FormData): Promise<ActionResult> {
  const { supabase, profile } = await requireAdmin();
  const body = String(formData.get("body") ?? "").trim();
  if (!body) return fail("메모 내용을 입력해 주세요.");
  if (profile.role === "demo" && body.length > DEMO_NOTE_MAX) return fail("데모 계정 메모는 300자까지입니다.");
  if (body.length > NOTE_MAX) return fail("메모는 1000자까지입니다.");
  const { error } = await supabase
    .from("inquiry_notes")
    .insert({ inquiry_id: id, author_id: profile.id, kind: "note", body });
  if (error) {
    // Length is checked above, so a demo RLS refusal means the shared note quota is used up.
    if (error.code === "42501" && profile.role === "demo") {
      return fail("데모 메모 한도에 도달했습니다. 매일 03:00에 초기화됩니다.");
    }
    return fail("메모를 저장하지 못했습니다.");
  }
  refresh();
  return { ok: true };
}

// Same (id, formData) shape as the other actions so the client binds them uniformly.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function deleteInquiry(id: string, _formData: FormData): Promise<ActionResult> {
  const { supabase, profile } = await requireAdmin();
  // RLS turns a forbidden delete into "0 rows", not an error: count what was deleted.
  const { data, error } = await supabase.from("inquiries").delete().eq("id", id).select("id");
  if (error) return fail("삭제하지 못했습니다.");
  if (!data?.length) {
    if (profile.role === "demo") return fail("데모 계정은 삭제할 수 없습니다 (DB 권한으로 차단됨)");
    if (profile.role === "staff") return fail("삭제 권한이 없습니다 (DB 권한으로 차단됨)");
    return fail("이미 삭제되었거나 없는 문의입니다.");
  }
  refresh();
  redirect("/admin/inquiries");
}
