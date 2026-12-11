import "server-only";
import { createClient } from "@supabase/supabase-js";
import { log } from "@/lib/log";
import type { ProcessedImage } from "@/lib/works/image";

/**
 * 이 모듈만 이미지 버킷에 쓴다. 권한 확인은 호출하는 Action이 세션과 RLS로 먼저 한다.
 * import 위치는 serviceRoleIsolation.test.ts가 강제한다.
 * (Only this module writes to the image buckets: authenticated users have no
 * storage write policies. The key has full rights; isolation is enforced in
 * code and tests, not by Postgres.)
 */
export type WorkBucket = "portfolio" | "portfolio-demo";

function serviceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are not set");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

const CONTENT_TYPE = "image/webp";

export async function storeWorkImage(
  bucket: WorkBucket,
  workId: number,
  image: ProcessedImage,
): Promise<{ path: string; thumbPath: string }> {
  const storage = serviceClient().storage.from(bucket);
  const base = `works/${workId}/${crypto.randomUUID()}`;
  const path = `${base}.webp`;
  const thumbPath = `${base}_s.webp`;

  const first = await storage.upload(path, image.large.data, { contentType: CONTENT_TYPE });
  if (first.error) throw new Error(`image upload failed: ${first.error.message}`);

  const second = await storage.upload(thumbPath, image.thumb.data, { contentType: CONTENT_TYPE });
  if (second.error) {
    const cleanup = await storage.remove([path]);
    if (cleanup.error) log.error("image cleanup failed", { message: cleanup.error.message });
    throw new Error(`thumbnail upload failed: ${second.error.message}`);
  }
  return { path, thumbPath };
}

export async function removeWorkImageFiles(bucket: WorkBucket, paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  try {
    const { error } = await serviceClient().storage.from(bucket).remove(paths);
    if (error) log.error("image remove failed", { message: error.message });
  } catch (err) {
    log.error("image remove threw", { err });
  }
}
