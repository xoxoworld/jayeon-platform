import sharp from "sharp";
import { afterAll, describe, expect, it } from "vitest";
import { processImage } from "@/lib/works/image";
import { removeWorkImageFiles, storeWorkImage } from "@/lib/supabase/imageStore";
import { anonClient, serviceClient } from "./helpers";

const admin = serviceClient();
const anon = anonClient();
const WORK_ID = 987654;
const created: { bucket: "portfolio" | "portfolio-demo"; paths: string[] }[] = [];

afterAll(async () => {
  for (const c of created) await admin.storage.from(c.bucket).remove(c.paths);
});

async function sample() {
  const input = await sharp({ create: { width: 64, height: 48, channels: 3, background: "#c33" } })
    .jpeg()
    .toBuffer();
  return processImage(input);
}

describe("image store", () => {
  it("stores large and thumb under works/<id>/ and they are publicly readable in portfolio", async () => {
    const { path, thumbPath } = await storeWorkImage("portfolio", WORK_ID, await sample());
    created.push({ bucket: "portfolio", paths: [path, thumbPath] });
    expect(path).toMatch(new RegExp(`^works/${WORK_ID}/[0-9a-f-]{36}\.webp$`));
    expect(thumbPath).toMatch(new RegExp(`^works/${WORK_ID}/[0-9a-f-]{36}_s\.webp$`));
    for (const p of [path, thumbPath]) {
      const url = anon.storage.from("portfolio").getPublicUrl(p).data.publicUrl;
      const res = await fetch(url);
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toContain("image/webp");
    }
  });

  it("removeWorkImageFiles deletes both", async () => {
    const { path, thumbPath } = await storeWorkImage("portfolio", WORK_ID, await sample());
    await removeWorkImageFiles("portfolio", [path, thumbPath]);
    for (const p of [path, thumbPath]) {
      const url = anon.storage.from("portfolio").getPublicUrl(p).data.publicUrl;
      expect((await fetch(url)).status).not.toBe(200);
    }
    await removeWorkImageFiles("portfolio", []);
  });

  it("portfolio-demo files are not publicly readable", async () => {
    const { path, thumbPath } = await storeWorkImage("portfolio-demo", WORK_ID, await sample());
    created.push({ bucket: "portfolio-demo", paths: [path, thumbPath] });
    const url = anon.storage.from("portfolio-demo").getPublicUrl(path).data.publicUrl;
    expect((await fetch(url)).status).not.toBe(200);
    const signed = await admin.storage.from("portfolio-demo").createSignedUrl(path, 60);
    expect(signed.error).toBeNull();
  });
});
