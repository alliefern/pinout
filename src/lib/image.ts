import { PinoutError } from "./errors";

/** Anything the browser might hand us from a camera roll. */
export const AVATAR_ACCEPT = "image/*,.heic,.heif";

const MAX_INPUT = 40 * 1024 * 1024;

async function decode(file: File): Promise<CanvasImageSource & { width: number; height: number }> {
  try {
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    // Safari is happier with an <img> for some formats (HEIC included)
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.decoding = "async";
      img.src = url;
      await img.decode();
      return Object.assign(img, { width: img.naturalWidth, height: img.naturalHeight });
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob | null>((r) => canvas.toBlob(r, type, quality));
}

/**
 * Turns any photo into a small square avatar: center crop, 384px, WebP
 * (JPEG where WebP encoding isn't supported). A 12MB phone shot comes out
 * around 30-60KB, so size limits and storage quotas stop mattering.
 */
export async function normalizeAvatar(file: File, size = 384): Promise<File> {
  if (file.size > MAX_INPUT) throw new PinoutError("too_large", "That photo is huge. Try one under 40MB.");
  const looksImage = file.type.startsWith("image/") || /\.(heic|heif|avif|jpe?g|png|gif|webp)$/i.test(file.name);
  if (!looksImage) throw new PinoutError("bad_type", "Pick a photo (JPG, PNG, WebP or HEIC).");
  // mock scanner hook stays intact for the demo
  if (/nsfw/i.test(file.name)) throw new PinoutError("nsfw");

  let src: Awaited<ReturnType<typeof decode>>;
  try {
    src = await decode(file);
  } catch {
    throw new PinoutError("bad_type", "This browser can't open that format. Try a JPG or PNG.");
  }
  const side = Math.min(src.width, src.height);
  if (!side) throw new PinoutError("bad_type", "That image looks empty.");
  const out = Math.min(size, side);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = out;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, (src.width - side) / 2, (src.height - side) / 2, side, side, 0, 0, out, out);
  if ("close" in src && typeof src.close === "function") src.close();

  let blob = await toBlob(canvas, "image/webp", 0.86);
  if (!blob || blob.type !== "image/webp") blob = await toBlob(canvas, "image/jpeg", 0.88);
  if (!blob) throw new PinoutError("unknown", "Couldn't process that photo.");
  const ext = blob.type === "image/webp" ? "webp" : "jpg";
  return new File([blob], `avatar.${ext}`, { type: blob.type });
}

/** Header photos: center-cropped to a wide 3:1 strip, 1500px, WebP. */
export async function normalizeHeader(file: File): Promise<File> {
  if (file.size > MAX_INPUT) throw new PinoutError("too_large", "That photo is huge. Try one under 40MB.");
  const looksImage = file.type.startsWith("image/") || /\.(heic|heif|avif|jpe?g|png|gif|webp)$/i.test(file.name);
  if (!looksImage) throw new PinoutError("bad_type", "Pick a photo (JPG, PNG, WebP or HEIC).");
  if (/nsfw/i.test(file.name)) throw new PinoutError("nsfw");
  let src: Awaited<ReturnType<typeof decode>>;
  try {
    src = await decode(file);
  } catch {
    throw new PinoutError("bad_type", "This browser can't open that format. Try a JPG or PNG.");
  }
  const ratio = 3;
  let sw = src.width;
  let sh = Math.round(sw / ratio);
  if (sh > src.height) {
    sh = src.height;
    sw = Math.round(sh * ratio);
  }
  const outW = Math.min(1500, sw);
  const outH = Math.round(outW / ratio);
  const canvas = document.createElement("canvas");
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, 0, 0, outW, outH);
  if ("close" in src && typeof src.close === "function") src.close();
  let blob = await toBlob(canvas, "image/webp", 0.82);
  if (!blob || blob.type !== "image/webp") blob = await toBlob(canvas, "image/jpeg", 0.85);
  if (!blob) throw new PinoutError("unknown", "Couldn't process that photo.");
  return new File([blob], `header.${blob.type === "image/webp" ? "webp" : "jpg"}`, { type: blob.type });
}

/** CSS-safe background value for a stored header photo (https or our own data URLs only). */
export function headerArt(url: string | null | undefined): string | null {
  if (!url) return null;
  if (!/^https:\/\//.test(url) && !/^data:image\/(webp|jpeg|png);base64,/.test(url)) return null;
  return `url("${url.replace(/["\\\n\r()]/g, "")}")`;
}

/** Page backgrounds (and About-box pictures, at a smaller cap): keep the shape, cap the long side, WebP. */
export async function normalizeBackground(file: File, maxSide = 2400): Promise<File> {
  if (file.size > MAX_INPUT) throw new PinoutError("too_large", "That photo is huge. Try one under 40MB.");
  const looksImage = file.type.startsWith("image/") || /\.(heic|heif|avif|jpe?g|png|gif|webp)$/i.test(file.name);
  if (!looksImage) throw new PinoutError("bad_type", "Pick a photo (JPG, PNG, WebP or HEIC).");
  if (/nsfw/i.test(file.name)) throw new PinoutError("nsfw");
  let src: Awaited<ReturnType<typeof decode>>;
  try {
    src = await decode(file);
  } catch {
    throw new PinoutError("bad_type", "This browser can't open that format. Try a JPG or PNG.");
  }
  const scale = Math.min(1, maxSide / Math.max(src.width, src.height));
  const w = Math.max(1, Math.round(src.width * scale));
  const h = Math.max(1, Math.round(src.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, 0, 0, w, h);
  if ("close" in src && typeof src.close === "function") src.close();
  let blob = await toBlob(canvas, "image/webp", 0.8);
  if (!blob || blob.type !== "image/webp") blob = await toBlob(canvas, "image/jpeg", 0.82);
  // very detailed photos can still be big: squeeze once more to stay under the 2MB upload cap
  if (blob && blob.size > 1_800_000) blob = (await toBlob(canvas, blob.type, 0.6)) ?? blob;
  if (!blob) throw new PinoutError("unknown", "Couldn't process that photo.");
  return new File([blob], `background.${blob.type === "image/webp" ? "webp" : "jpg"}`, { type: blob.type });
}
