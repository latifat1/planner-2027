// Client-side image preparation (runs in the browser only).

export class ImageValidationError extends Error {}

export type PreparedImage = {
  blob: Blob;
  ext: "webp" | "jpg";
  contentType: "image/webp" | "image/jpeg";
};

export type PrepareImageOptions = {
  /** Longest side after resize, in pixels. */
  maxPx: number;
  /** Max size of the ORIGINAL file, in bytes. */
  maxBytes: number;
  quality?: number;
};

const UNSUPPORTED_FORMAT =
  "Ce format d'image n'est pas pris en charge. Essaie avec une photo JPG ou PNG.";

const formatMb = (bytes: number) => `${Math.round(bytes / (1024 * 1024))} Mo`;

/**
 * Validates and resizes an image: image only, size ≤ maxBytes, longest side
 * ≤ maxPx, re-encoded as WebP (or JPEG if the browser cannot encode WebP).
 * Throws ImageValidationError with a French message.
 */
export async function prepareImage(
  file: File,
  { maxPx, maxBytes, quality = 0.85 }: PrepareImageOptions,
): Promise<PreparedImage> {
  const isHeicByName = /\.(heic|heif)$/i.test(file.name);
  if (!file.type.startsWith("image/") && !isHeicByName) {
    throw new ImageValidationError("Ce fichier n'est pas une image. Choisis une photo.");
  }
  if (file.size > maxBytes) {
    throw new ImageValidationError(
      `Cette photo dépasse ${formatMb(maxBytes)}. Choisis une image plus légère.`,
    );
  }

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    // Typically HEIC/HEIF from iPhone on browsers that cannot decode it.
    throw new ImageValidationError(UNSUPPORTED_FORMAT);
  }

  const scale = Math.min(1, maxPx / Math.max(bitmap.width, bitmap.height));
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

  const webp = await toBlob(canvas, "image/webp", quality);
  // Browsers that can't encode WebP silently return PNG instead.
  if (webp?.type === "image/webp") {
    return { blob: webp, ext: "webp", contentType: "image/webp" };
  }

  const jpeg = await toBlob(canvas, "image/jpeg", quality);
  if (!jpeg) throw new ImageValidationError(UNSUPPORTED_FORMAT);
  return { blob: jpeg, ext: "jpg", contentType: "image/jpeg" };
}

/** Avatar: 512px, 5 Mo. */
export const prepareAvatar = (file: File) =>
  prepareImage(file, { maxPx: 512, maxBytes: 5 * 1024 * 1024 });

/** Vision board image: 1600px, 10 Mo. */
export const prepareVisionImage = (file: File) =>
  prepareImage(file, { maxPx: 1600, maxBytes: 10 * 1024 * 1024 });

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}
