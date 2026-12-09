// @vitest-environment node
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { MAX_INPUT_PIXELS } from "@/lib/works/limits";
import { ImageRejected, processImage } from "@/lib/works/image";

const make = (w: number, h: number) =>
  sharp({ create: { width: w, height: h, channels: 3, background: { r: 200, g: 100, b: 50 } } });

async function check(
  input: Buffer,
  large: [number, number],
  thumb: [number, number],
) {
  const r = await processImage(input);
  expect([r.large.width, r.large.height]).toEqual(large);
  expect([r.thumb.width, r.thumb.height]).toEqual(thumb);
  expect((await sharp(r.large.data).metadata()).format).toBe("webp");
  expect((await sharp(r.thumb.data).metadata()).format).toBe("webp");
  expect((await sharp(r.large.data).metadata()).width).toBe(large[0]);
}

describe("processImage", () => {
  it("landscape 4000x3000 jpeg → large 1280x960 webp, thumb 640x480 webp", async () => {
    await check(await make(4000, 3000).jpeg().toBuffer(), [1280, 960], [640, 480]);
  });
  it("portrait 3000x4000 → large 960x1280, thumb 640x853", async () => {
    await check(await make(3000, 4000).jpeg().toBuffer(), [960, 1280], [640, 853]);
  });
  it("small 800x600 is not enlarged → large 800x600, thumb 640x480", async () => {
    await check(await make(800, 600).png().toBuffer(), [800, 600], [640, 480]);
  });
  it("tiny 300x200 → large 300x200, thumb 300x200", async () => {
    await check(await make(300, 200).webp().toBuffer(), [300, 200], [300, 200]);
  });
  it("applies EXIF orientation", async () => {
    const input = await make(4000, 3000).jpeg().withMetadata({ orientation: 6 }).toBuffer();
    await check(input, [960, 1280], [640, 853]);
  });
  it("strips metadata", async () => {
    const input = await make(800, 600).jpeg().withMetadata({ orientation: 6 }).toBuffer();
    const r = await processImage(input);
    expect((await sharp(r.large.data).metadata()).exif).toBeUndefined();
    expect((await sharp(r.thumb.data).metadata()).exif).toBeUndefined();
  });
  it("rejects non-image bytes", async () => {
    await expect(processImage(Buffer.from("not an image"))).rejects.toBeInstanceOf(ImageRejected);
  });
  it("rejects gif", async () => {
    const gif = await make(50, 50).gif().toBuffer();
    await expect(processImage(gif)).rejects.toBeInstanceOf(ImageRejected);
  });
  it("rejects over MAX_INPUT_PIXELS", async () => {
    expect(8000 * 6000).toBeGreaterThan(MAX_INPUT_PIXELS);
    const png = await make(8000, 6000).png({ compressionLevel: 9 }).toBuffer();
    await expect(processImage(png)).rejects.toBeInstanceOf(ImageRejected);
  }, 30000);
});
