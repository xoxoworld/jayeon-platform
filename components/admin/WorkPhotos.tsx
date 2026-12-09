"use client";

import { useState, useTransition } from "react";
import { createClient } from "@supabase/supabase-js";
import { deleteImage, moveImage, processUpload, requestUpload } from "@/app/admin/(panel)/works/photoActions";
import type { AdminWorkImage } from "@/lib/admin/works";
import { uploadRequestSchema } from "@/lib/works/schema";

type Item = { key: number; name: string; status: string; failed: boolean };

let seq = 0;

export function WorkPhotos({
  workId,
  images,
  disabled,
}: {
  workId: number;
  images: AdminWorkImage[];
  disabled: boolean;
}) {
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const patch = (key: number, status: string, failed = false) =>
    setItems((prev) => prev.map((i) => (i.key === key ? { ...i, status, failed } : i)));

  async function uploadAll(files: File[]) {
    setBusy(true);
    const entries = files.map((f) => ({ file: f, key: ++seq }));
    setItems((prev) => [
      ...prev,
      ...entries.map((e) => ({ key: e.key, name: e.file.name, status: "대기 중", failed: false })),
    ]);
    const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
    for (const { file, key } of entries) {
      try {
        const check = uploadRequestSchema.safeParse({ size: file.size, type: file.type });
        if (!check.success) {
          patch(key, check.error.issues[0].message, true);
          continue;
        }
        patch(key, "올리는 중");
        const req = await requestUpload(workId, { size: file.size, type: file.type });
        if (!req.ok) {
          patch(key, req.message, true);
          continue;
        }
        const { error: upErr } = await supabase.storage.from("uploads").uploadToSignedUrl(req.path, req.token, file);
        if (upErr) {
          patch(key, "업로드에 실패했습니다.", true);
          continue;
        }
        patch(key, "처리 중");
        const done = await processUpload(workId, req.path);
        if (!done.ok) patch(key, done.message, true);
        else patch(key, "완료");
      } catch {
        patch(key, "업로드에 실패했습니다.", true);
      }
    }
    setBusy(false);
  }

  function run(fn: () => Promise<{ ok: boolean; message?: string }>) {
    setError(null);
    startTransition(async () => {
      const r = await fn();
      if (!r.ok) setError(r.message ?? "처리하지 못했습니다.");
    });
  }

  return (
    <div className="admin-photos">
      <label className="admin-btn admin-photos__pick">
        <span>사진 추가</span>
        <input
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          aria-label="사진 추가"
          disabled={disabled || busy}
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = "";
            if (files.length) void uploadAll(files);
          }}
        />
      </label>
      {items.length > 0 && (
        <ul className="admin-photos__status">
          {items.map((i) => (
            <li key={i.key} className={i.failed ? "admin-photos__fail" : undefined}>
              <span>{i.name}</span> <span>{i.status}</span>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p className="admin-alert" role="alert">
          {error}
        </p>
      )}
      {images.length > 0 ? (
        <ul className="admin-photos__grid">
          {images.map((img, idx) => (
            <li key={img.id} className="admin-photo">
              {/* eslint-disable-next-line @next/next/no-img-element -- signed/remote URLs, admin only */}
              <img src={img.thumbUrl} alt={`사진 ${idx + 1}`} />
              <div className="admin-photo__btns">
                <button type="button" className="admin-btn" disabled={pending} onClick={() => run(() => moveImage(img.id, "up"))}>
                  ↑
                </button>
                <button type="button" className="admin-btn" disabled={pending} onClick={() => run(() => moveImage(img.id, "down"))}>
                  ↓
                </button>
                <button type="button" className="admin-btn" disabled={pending} onClick={() => run(() => moveImage(img.id, "first"))}>
                  대표로
                </button>
                <button type="button" className="admin-btn admin-btn--danger" disabled={pending} onClick={() => run(() => deleteImage(img.id))}>
                  삭제
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="admin-empty">등록된 사진이 없습니다.</p>
      )}
    </div>
  );
}
