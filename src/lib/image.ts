// Browser-only helpers to shrink phone photos before upload.

const MAX_SIDE = 2400; // plenty for reading small print
const THUMB_SIDE = 480;

async function decode(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  try {
    // Respects EXIF orientation, so photos aren't sideways.
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    // Fallback (e.g. HEIC on Safari decodes via <img>).
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

function render(src: ImageBitmap | HTMLImageElement, maxSide: number, quality: number) {
  const w = "naturalWidth" in src ? src.naturalWidth : src.width;
  const h = "naturalHeight" in src ? src.naturalHeight : src.height;
  const scale = Math.min(1, maxSide / Math.max(w, h));
  const cw = Math.round(w * scale);
  const ch = Math.round(h * scale);
  const canvas = document.createElement("canvas");
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; // flatten transparency
  ctx.fillRect(0, 0, cw, ch);
  ctx.drawImage(src, 0, 0, cw, ch);
  return new Promise<{ blob: Blob; width: number; height: number }>((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve({ blob: b, width: cw, height: ch }) : reject(new Error("Could not process image"))),
      "image/jpeg",
      quality,
    ),
  );
}

export type PreparedImage = { file: Blob; thumb: Blob; width: number; height: number };

/** Resize to ≤2400px JPEG plus a 480px thumbnail. */
export async function prepareImage(file: File): Promise<PreparedImage> {
  const src = await decode(file);
  try {
    const full = await render(src, MAX_SIDE, 0.85);
    const thumb = await render(src, THUMB_SIDE, 0.7);
    return { file: full.blob, thumb: thumb.blob, width: full.width, height: full.height };
  } finally {
    if ("close" in src) src.close();
  }
}
