import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const requestUpload = vi.fn();
const processUpload = vi.fn();
const uploadToSignedUrl = vi.fn();

vi.mock("@/app/admin/(panel)/works/photoActions", () => ({
  requestUpload: (...a: unknown[]) => requestUpload(...a),
  processUpload: (...a: unknown[]) => processUpload(...a),
  moveImage: vi.fn(),
  deleteImage: vi.fn(),
}));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({ storage: { from: () => ({ uploadToSignedUrl }) } }),
}));

import { WorkPhotos } from "@/components/admin/WorkPhotos";

const file = (name: string, type: string, size = 1000) => {
  const f = new File(["x"], name, { type });
  Object.defineProperty(f, "size", { value: size });
  return f;
};
const pick = (files: File[]) =>
  fireEvent.change(screen.getByLabelText("사진 추가"), { target: { files } });

beforeEach(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://localhost:54321";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
  requestUpload.mockReset();
  processUpload.mockReset();
  uploadToSignedUrl.mockReset().mockResolvedValue({ data: {}, error: null });
});
afterEach(cleanup);

const image = { id: 1, url: "u", thumbUrl: "t", sortOrder: 0, bucket: "portfolio" as const };

describe("WorkPhotos", () => {
  it("rejects heic before calling requestUpload", async () => {
    render(<WorkPhotos workId={1} images={[]} disabled={false} />);
    pick([file("a.heic", "image/heic")]);
    expect(await screen.findByText("10 MB 이하의 JPG · PNG · WebP 파일만 올릴 수 있습니다.")).toBeTruthy();
    expect(requestUpload).not.toHaveBeenCalled();
  });

  it("uploads files one by one and shows 완료", async () => {
    requestUpload.mockImplementation(async () => ({ ok: true, path: "p", token: "t" }));
    processUpload.mockResolvedValue({ ok: true, image });
    render(<WorkPhotos workId={1} images={[]} disabled={false} />);
    pick([file("a.jpg", "image/jpeg"), file("b.png", "image/png")]);
    await waitFor(() => expect(screen.getAllByText("완료")).toHaveLength(2));
    expect(requestUpload).toHaveBeenCalledTimes(2);
    expect(uploadToSignedUrl).toHaveBeenCalledTimes(2);
    expect(processUpload).toHaveBeenCalledTimes(2);
  });

  it("marks a failed file and continues with the next", async () => {
    requestUpload.mockImplementation(async () => ({ ok: true, path: "p", token: "t" }));
    processUpload
      .mockResolvedValueOnce({ ok: false, message: "이미지를 읽을 수 없습니다. 다른 파일을 올려 주세요." })
      .mockResolvedValueOnce({ ok: true, image });
    render(<WorkPhotos workId={1} images={[]} disabled={false} />);
    pick([file("a.jpg", "image/jpeg"), file("b.jpg", "image/jpeg")]);
    await waitFor(() => expect(screen.getAllByText("완료")).toHaveLength(1));
    expect(screen.getByText("이미지를 읽을 수 없습니다. 다른 파일을 올려 주세요.")).toBeTruthy();
    expect(processUpload).toHaveBeenCalledTimes(2);
  });
});
