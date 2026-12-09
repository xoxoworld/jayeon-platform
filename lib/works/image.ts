import "server-only";
import sharp, { type Sharp } from "sharp";
import { LARGE_LONG_EDGE, MAX_INPUT_PIXELS, THUMB_WIDTH } from "./limits";

export class ImageRejected extends Error {}

type Rendition = { data: Buffer; width: number; height: number };
export type ProcessedImage = { large: Rendition; thumb: Rendition };

const WEBP_QUALITY = 80;
const ALLOWED_FORMATS = new Set(["jpeg", "png", "webp"]);

const open = (input: Buffer) =>
  sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, failOn: "error" });

async function render(pipeline: Sharp): Promise<Rendition> {
  const { data, info } = await pipeline
    .webp({ quality: WEBP_QUALITY })
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

export async function processImage(input: Buffer): Promise<ProcessedImage> {
  try {
    const meta = await open(input).metadata();
    if (!meta.format || !ALLOWED_FORMATS.has(meta.format)) {
      throw new ImageRejected("unsupported image format");
    }
    // rotate() applies EXIF orientation; webp output carries no metadata by default.
    const [large, thumb] = await Promise.all([
      render(
        open(input)
          .rotate()
          .resize({
            width: LARGE_LONG_EDGE,
            height: LARGE_LONG_EDGE,
            fit: "inside",
            withoutEnlargement: true,
          }),
      ),
      render(open(input).rotate().resize({ width: THUMB_WIDTH, withoutEnlargement: true })),
    ]);
    return { large, thumb };
  } catch (err) {
    if (err instanceof ImageRejected) throw err;
    throw new ImageRejected(err instanceof Error ? err.message : "invalid image");
  }
}
