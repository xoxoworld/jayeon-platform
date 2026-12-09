import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { FIXTURE_PREFIX } from "@/lib/seed/fixtures";
import { anonClient, serviceClient } from "./helpers";
import { createTestUser } from "./users";

const admin = serviceClient();
const anon = anonClient();
const TAG = `${FIXTURE_PREFIX}storage-${Date.now().toString(36)}`;

type U = { id: string; client: SupabaseClient };
let owner: U, staff: U, demo: U;
const created: { bucket: string; path: string }[] = [];

// Smallest valid-ish payload; bucket checks mime type from the declared contentType.
const bytes = () => new Blob([new Uint8Array([1, 2, 3, 4])], { type: "image/jpeg" });

beforeAll(async () => {
  owner = await createTestUser("owner", "st");
  staff = await createTestUser("staff", "st");
  demo = await createTestUser("demo", "st");
});

afterAll(async () => {
  for (const f of created) await admin.storage.from(f.bucket).remove([f.path]);
});

describe("storage: uploads bucket", () => {
  it("admin can upload to own uploads folder", async () => {
    const path = `${owner.id}/${TAG}-a.jpg`;
    created.push({ bucket: "uploads", path });
    const r = await owner.client.storage.from("uploads").upload(path, bytes(), { contentType: "image/jpeg" });
    expect(r.error).toBeNull();

    const path2 = `${owner.id}/${TAG}-b.jpg`;
    created.push({ bucket: "uploads", path: path2 });
    const signed = await owner.client.storage.from("uploads").createSignedUploadUrl(path2);
    expect(signed.error).toBeNull();
    const up = await owner.client.storage
      .from("uploads")
      .uploadToSignedUrl(path2, signed.data!.token, bytes(), { contentType: "image/jpeg" });
    expect(up.error).toBeNull();

    const dl = await owner.client.storage.from("uploads").download(path);
    expect(dl.error).toBeNull();
  });

  it("cannot read another user's upload", async () => {
    const path = `${owner.id}/${TAG}-a.jpg`;
    const r = await demo.client.storage.from("uploads").download(path);
    expect(r.error).not.toBeNull();
    const w = await demo.client.storage
      .from("uploads")
      .upload(`${owner.id}/${TAG}-x.jpg`, bytes(), { contentType: "image/jpeg" });
    expect(w.error).not.toBeNull();
  });

  it("uploads rejects non-image mime and >10MB", async () => {
    const txt = await owner.client.storage
      .from("uploads")
      .upload(`${owner.id}/${TAG}-t.txt`, new Blob(["hi"], { type: "text/plain" }), { contentType: "text/plain" });
    expect(txt.error).not.toBeNull();
    const big = new Blob([new Uint8Array(10 * 1024 * 1024 + 1)], { type: "image/jpeg" });
    const r = await owner.client.storage
      .from("uploads")
      .upload(`${owner.id}/${TAG}-big.jpg`, big, { contentType: "image/jpeg" });
    expect(r.error).not.toBeNull();
  });
});

describe("storage: portfolio buckets", () => {
  it("no role can write portfolio or portfolio-demo with a session", async () => {
    for (const u of [owner, staff, demo]) {
      for (const bucket of ["portfolio", "portfolio-demo"]) {
        const r = await u.client.storage
          .from(bucket)
          .upload(`${TAG}-w.jpg`, bytes(), { contentType: "image/jpeg" });
        expect(r.error, bucket).not.toBeNull();
      }
    }
  });

  it("admins can create signed urls for portfolio-demo; anon cannot", async () => {
    const path = `${TAG}-demo.jpg`;
    created.push({ bucket: "portfolio-demo", path });
    const put = await admin.storage.from("portfolio-demo").upload(path, bytes(), { contentType: "image/jpeg" });
    expect(put.error).toBeNull();
    for (const u of [owner, staff, demo]) {
      const s = await u.client.storage.from("portfolio-demo").createSignedUrl(path, 60);
      expect(s.error).toBeNull();
      expect(s.data?.signedUrl).toBeTruthy();
    }
    const a = await anon.storage.from("portfolio-demo").createSignedUrl(path, 60);
    expect(a.error).not.toBeNull();
  });
});
