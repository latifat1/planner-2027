// Client-side image preparation (runs in the browser only).

export const MAX_AVATAR_INPUT_BYTES = 5 * 1024 * 1024;
const MAX_AVATAR_SIZE_PX = 512;
const QUALITY = 0.85;

export class ImageValidationError extends Error {}

export type PreparedImage = {
  blob: Blob;
  ext: "webp" | "jpg";
  contentType: "image/webp" | "image/jpeg";
};

const UNSUPPORTED_FORMAT =
  "Ce format d'image n'est pas pris en charge. Essaie avec une photo JPG ou PNG.";

/**
 * Validates and resizes an avatar: image only, ≤ 5 Mo, longest side ≤ 512 px,
 * re-encoded as WebP (or JPEG if the browser cannot encode WebP).
 * Throws ImageValidationError with a French message.
 */
export async function prepareAvatar(file: File): Promise<PreparedImage> {
  const isHeicByName = /\.(heic|heif)$/i.test(file.name);
  if (!file.type.startsWith("image/") && !isHeicByName) {
    throw new ImageValidationError("Ce fichier n'est pas une image. Choisis une photo.");
  }
  if (file.size > MAX_AVATAR_INPUT_BYTES) {
    throw new ImageValidationError("Cette photo dépasse 5 Mo. Choisis une image plus légère.");
  }

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    // Typically HEIC/HEIF from iPhone on browsers that cannot decode it.
    throw new ImageValidationError(UNSUPPORTED_FORMAT);
  }

  const scale = Math.min(1, MAX_AVATAR_SIZE_PX / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new ImageValidationError(UNSUPPORTED_FORMAT);

  // White background so transparent PNGs don't turn black in JPEG.
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const webp = await toBlob(canvas, "image/webp");
  // Browsers that can't encode WebP silently return PNG instead.
  if (webp?.type === "image/webp") {
    return { blob: webp, ext: "webp", contentType: "image/webp" };
  }

  const jpeg = await toBlob(canvas, "image/jpeg");
  if (!jpeg) throw new ImageValidationError(UNSUPPORTED_FORMAT);
  return { blob: jpeg, ext: "jpg", contentType: "image/jpeg" };
}

function toBlob(canvas: HTMLCanvasElement, type: string): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, QUALITY));
}
