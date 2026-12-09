"use server";

import { revalidatePath, updateTag } from "next/cache";
import { requireAdmin } from "@/lib/auth/admin";
import { TAGS } from "@/lib/data/types";
import type { AdminWorkImage } from "@/lib/admin/works";
import { MAX_IMAGES_PER_WORK } from "@/lib/works/limits";
import { ImageRejected, processImage } from "@/lib/works/image";
import { uploadRequestSchema } from "@/lib/works/schema";
import { removeWorkImageFiles, storeWorkImage, type WorkBucket } from "@/lib/supabase/imageStore";

export type PhotoResult<T = object> = ({ ok: true } & T) | { ok: false; message: string };

const fail = (message: string) => ({ ok: false as const, message });
const refresh = () => revalidatePath("/admin/works", "layout");

const MSG_PER_WORK = "실적당 사진은 10장까지입니다.";
const MSG_DEMO_CAP = "데모 계정의 업로드 한도(30장)에 도달했습니다. 매일 03:00에 초기화됩니다.";
const MSG_UNREADABLE = "이미지를 읽을 수 없습니다. 다른 파일을 올려 주세요.";
const MSG_DEMO_EDIT = "데모 계정은 직접 만든 실적만 수정할 수 있습니다 (DB 권한으로 차단됨)";

type Admin = Awaited<ReturnType<typeof requireAdmin>>;

// can_edit_work is the same check RLS runs on insert; asking first keeps refused
// users from ever reaching storage (the public bucket included).
async function editDenial(supabase: Admin["supabase"], role: Admin["profile"]["role"], workId: number) {
  const { data, error } = await supabase.rpc("can_edit_work", { p_work_id: workId });
  if (!error && data === true) return null;
  return fail(role === "demo" ? MSG_DEMO_EDIT : "수정할 수 없는 실적입니다.");
}

// Demo accounts share a daily upload cap; asking up front keeps a capped demo from
// downloading, resizing and storing a photo that the work_images insert would refuse.
async function quotaDenial(supabase: Admin["supabase"]) {
  const { data, error } = await supabase.rpc("demo_upload_allowed");
  if (error) return fail("업로드를 준비하지 못했습니다.");
  return data === true ? null : fail(MSG_DEMO_CAP);
}

/**
 * Photo mutations. Reads and the work_images writes run as the signed-in user
 * (RLS decides); only the storage writes go through imageStore.
 */
export async function requestUpload(
  workId: number,
  meta: { size: number; type: string },
): Promise<PhotoResult<{ path: string; token: string }>> {
  const { supabase, profile } = await requireAdmin();
  const parsed = uploadRequestSchema.safeParse(meta);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "10 MB 이하의 JPG · PNG · WebP 파일만 올릴 수 있습니다.");

  const denied = await editDenial(supabase, profile.role, workId);
  if (denied) return denied;
  const capped = await quotaDenial(supabase);
  if (capped) return capped;

  const { data: work } = await supabase.from("works").select("id, is_demo").eq("id", workId).maybeSingle();
  if (!work) return fail("수정할 수 없는 실적입니다.");

  const { data: images } = await supabase.from("work_images").select("id").eq("work_id", workId);
  if ((images?.length ?? 0) >= MAX_IMAGES_PER_WORK) return fail(MSG_PER_WORK);

  const { data, error } = await supabase.storage
    .from("uploads")
    .createSignedUploadUrl(`${profile.id}/${crypto.randomUUID()}`);
  if (error || !data) return fail("업로드를 준비하지 못했습니다.");
  return { ok: true, path: data.path, token: data.token };
}

async function toAdminImage(
  supabase: Awaited<ReturnType<typeof requireAdmin>>["supabase"],
  bucket: WorkBucket,
  row: { id: number; path: string; thumb_path: string; sort_order: number },
): Promise<AdminWorkImage> {
  const storage = supabase.storage.from(bucket);
  let url = "";
  let thumbUrl = "";
  if (bucket === "portfolio") {
    url = storage.getPublicUrl(row.path).data.publicUrl;
    thumbUrl = storage.getPublicUrl(row.thumb_path).data.publicUrl;
  } else {
    const [a, b] = await Promise.all([
      storage.createSignedUrl(row.path, 3600),
      storage.createSignedUrl(row.thumb_path, 3600),
    ]);
    url = a.data?.signedUrl ?? "";
    thumbUrl = b.data?.signedUrl ?? "";
  }
  return { id: row.id, url, thumbUrl, sortOrder: row.sort_order, bucket };
}

export async function processUpload(
  workId: number,
  path: string,
): Promise<PhotoResult<{ image: AdminWorkImage }>> {
  const { supabase, profile } = await requireAdmin();
  const prefix = `${profile.id}/`;
  if (typeof path !== "string" || !path.startsWith(prefix) || !/^[0-9a-f-]{36}$/.test(path.slice(prefix.length))) {
    return fail("잘못된 업로드 경로입니다.");
  }

  try {
    const denied = await editDenial(supabase, profile.role, workId);
    if (denied) return denied;
    const capped = await quotaDenial(supabase);
    if (capped) return capped;

    const { data: work } = await supabase.from("works").select("id, is_demo").eq("id", workId).maybeSingle();
    if (!work) return fail("수정할 수 없는 실적입니다.");
    const isDemo = (work as { is_demo: boolean }).is_demo === true;
    const bucket: WorkBucket = isDemo ? "portfolio-demo" : "portfolio";

    const { data: existing } = await supabase.from("work_images").select("sort_order").eq("work_id", workId);
    const rows = (existing ?? []) as { sort_order: number }[];
    if (rows.length >= MAX_IMAGES_PER_WORK) return fail(MSG_PER_WORK);
    const nextOrder = rows.reduce((max, r) => Math.max(max, r.sort_order), -1) + 1;

    const { data: blob, error: dlError } = await supabase.storage.from("uploads").download(path);
    if (dlError || !blob) return fail("업로드한 파일을 찾을 수 없습니다.");

    let processed;
    try {
      processed = await processImage(Buffer.from(await blob.arrayBuffer()));
    } catch (err) {
      if (err instanceof ImageRejected) return fail(MSG_UNREADABLE);
      throw err;
    }

    let stored: { path: string; thumbPath: string };
    try {
      stored = await storeWorkImage(bucket, workId, processed);
    } catch {
      return fail("사진을 저장하지 못했습니다.");
    }

    const { data: row, error } = await supabase
      .from("work_images")
      .insert({
        work_id: workId,
        path: stored.path,
        thumb_path: stored.thumbPath,
        width: processed.large.width,
        height: processed.large.height,
        sort_order: nextOrder,
        storage_bucket: bucket,
      })
      .select("id, path, thumb_path, sort_order")
      .single();
    if (error || !row) {
      await removeWorkImageFiles(bucket, [stored.path, stored.thumbPath]);
      if (error?.code === "42501") {
        // Pre-checks passed, so a concurrent upload filled the work or the demo cap hit.
        const { data: now } = await supabase.from("work_images").select("id").eq("work_id", workId);
        if ((now?.length ?? 0) >= MAX_IMAGES_PER_WORK || !isDemo) return fail(MSG_PER_WORK);
        return fail(MSG_DEMO_CAP);
      }
      return fail("사진을 저장하지 못했습니다.");
    }

    if (!isDemo) updateTag(TAGS.works);
    refresh();
    const image = await toAdminImage(supabase, bucket, row as never);
    return { ok: true, image };
  } finally {
    // The original is temporary whatever happened above.
    await supabase.storage.from("uploads").remove([path]);
  }
}

export async function moveImage(imageId: number, to: "up" | "down" | "first"): Promise<PhotoResult> {
  const { supabase, profile } = await requireAdmin();
  if (to !== "up" && to !== "down" && to !== "first") return fail("잘못된 요청입니다.");
  const { data: img } = await supabase
    .from("work_images")
    .select("work_id, works(is_demo)")
    .eq("id", imageId)
    .maybeSingle();
  if (!img) return fail("사진을 찾을 수 없습니다.");
  const { work_id: workId, works } = img as unknown as { work_id: number; works: { is_demo: boolean } | null };

  const { data: siblings } = await supabase
    .from("work_images")
    .select("id, sort_order")
    .eq("work_id", workId)
    .order("sort_order", { ascending: true })
    .order("id", { ascending: true });
  const ids = ((siblings ?? []) as { id: number; sort_order: number }[]);
  const current = new Map(ids.map((s) => [s.id, s.sort_order]));
  const order = ids.map((s) => s.id);
  const index = order.indexOf(imageId);
  if (index < 0) return fail("사진을 찾을 수 없습니다.");

  const target = to === "first" ? 0 : to === "up" ? index - 1 : index + 1;
  if (target < 0 || target >= order.length || target === index) return { ok: true }; // nothing moves
  order.splice(index, 1);
  order.splice(target, 0, imageId);

  for (let i = 0; i < order.length; i++) {
    if (current.get(order[i]) === i) continue;
    const { data, error } = await supabase
      .from("work_images")
      .update({ sort_order: i })
      .eq("id", order[i])
      .select("id");
    if (error) return fail("순서를 바꾸지 못했습니다.");
    if (!data?.length) {
      return fail(profile.role === "demo" ? MSG_DEMO_EDIT : "수정할 수 없는 실적입니다.");
    }
  }

  if (works?.is_demo !== true) updateTag(TAGS.works);
  refresh();
  return { ok: true };
}

export async function deleteImage(imageId: number): Promise<PhotoResult> {
  const { supabase, profile } = await requireAdmin();
  const { data, error } = await supabase
    .from("work_images")
    .delete()
    .eq("id", imageId)
    .select("path, thumb_path, storage_bucket, work_id");
  if (error) return fail("사진을 삭제하지 못했습니다.");
  if (!data?.length) {
    return fail(profile.role === "demo" ? MSG_DEMO_EDIT : "삭제할 수 없는 사진입니다.");
  }

  const rows = data as { path: string; thumb_path: string; storage_bucket: WorkBucket }[];
  const byBucket = new Map<WorkBucket, string[]>();
  for (const r of rows) {
    const list = byBucket.get(r.storage_bucket) ?? [];
    list.push(r.path, r.thumb_path);
    byBucket.set(r.storage_bucket, list);
  }
  for (const [bucket, paths] of byBucket) await removeWorkImageFiles(bucket, paths);

  if (rows.some((r) => r.storage_bucket === "portfolio")) updateTag(TAGS.works);
  refresh();
  return { ok: true };
}
