import sharp from "sharp";
import {
  maxImageBytes, maxImageDimension, maxImagePixels, WardrobeError,
} from "../studio/wardrobe-contract.ts";

const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const pngEnd = Buffer.from([0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130]);

function imageFormat(bytes: Buffer): ImageFormat | undefined {
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "jpeg";
  if (bytes.subarray(0, 8).equals(pngSignature)) return "png";
  if (bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") return "webp";
}

export const imageMimes = { jpeg: "image/jpeg", png: "image/png", webp: "image/webp" } as const;
export type ImageFormat = keyof typeof imageMimes;

export async function validateImage(file: File) {
  if (!file.size) throw new WardrobeError("The image is empty.");
  if (file.size > maxImageBytes) throw new WardrobeError("Images must be 10 MB or smaller.", 413);

  const bytes = Buffer.from(await file.arrayBuffer());
  const format = imageFormat(bytes);
  if (!format) throw new WardrobeError("Choose a JPEG, PNG, or WebP image.", 415);

  if (format === "png" && !bytes.subarray(-12).equals(pngEnd)) {
    throw new WardrobeError("The image is incomplete or corrupted.");
  }

  try {
    const decoder = sharp(bytes, { failOn: "warning", limitInputPixels: maxImagePixels });
    const info = await decoder.metadata();
    if (info.format !== format || !info.width || !info.height) {
      throw new WardrobeError("The image header is invalid.");
    }
    if (info.width > maxImageDimension || info.height > maxImageDimension ||
      info.width * info.height > maxImagePixels) {
      throw new WardrobeError("Images must be at most 8192 pixels per side and 24 megapixels.", 413);
    }
    if ((info.pages ?? 1) > 1) throw new WardrobeError("Choose a still image.");
    // Decode the entire image so a valid header cannot hide damaged pixels.
    await decoder.raw().toBuffer();
    return { bytes, format, width: info.width, height: info.height };
  } catch (error) {
    if (error instanceof WardrobeError) throw error;
    if (error instanceof Error && error.message.includes("pixel limit")) {
      throw new WardrobeError("Images must be at most 24 megapixels.", 413);
    }
    throw new WardrobeError("The image is incomplete or corrupted.");
  }
}
