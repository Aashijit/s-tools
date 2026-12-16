import "server-only";
import { randomUUID } from "node:crypto";
import { deleteObjects, putObject } from "./storage";

export const MAX_UPLOAD_BYTES = Number(process.env.MAX_UPLOAD_MB || 25) * 1024 * 1024;

/** Identify the real file type from its first bytes (never trust the client). */
export function sniff(b: Uint8Array): { mime: string; ext: string } | null {
  const ascii = (from: number, to: number) => String.fromCharCode(...b.subarray(from, to));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { mime: "image/jpeg", ext: "jpg" };
  if (b[0] === 0x89 && ascii(1, 4) === "PNG") return { mime: "image/png", ext: "png" };
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return { mime: "image/webp", ext: "webp" };
  if (ascii(0, 5) === "%PDF-") return { mime: "application/pdf", ext: "pdf" };
  return null;
}

const int = (v: FormDataEntryValue | null | undefined) => {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
};

export type StoredFile = {
  storage_key: string;
  thumb_key: string | null;
  mime_type: string;
  original_name: string | null;
  size_bytes: number;
  width: number | null;
  height: number | null;
};

/**
 * Reads one page from a multipart request (`file`, optional `thumb`, `width`, `height`),
 * checks it and stores it under `prefix`. Then `save` records it; if that fails the
 * stored objects are removed again.
 */
export async function handleUpload(
  req: Request,
  prefix: string,
  save: (file: StoredFile) => Promise<string>,
): Promise<{ ok: true; id: string } | { ok: false; error: string; status: number }> {
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return { ok: false, error: "No file received", status: 400 };
  if (file.size === 0) return { ok: false, error: "The file is empty", status: 400 };
  if (file.size > MAX_UPLOAD_BYTES) {
    return { ok: false, error: `Files can be at most ${MAX_UPLOAD_BYTES / 1024 / 1024} MB`, status: 400 };
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = sniff(bytes);
  if (!type) return { ok: false, error: "Only photos (JPEG, PNG, WebP) and PDF files are supported", status: 400 };

  const base = `${prefix}/${randomUUID()}`;
  const storageKey = `${base}.${type.ext}`;
  let thumbKey: string | null = null;
  const thumb = form?.get("thumb");
  const uploaded: string[] = [];
  try {
    await putObject(storageKey, bytes, type.mime);
    uploaded.push(storageKey);
    if (thumb instanceof File && thumb.size > 0 && thumb.size < 1024 * 1024) {
      const tb = new Uint8Array(await thumb.arrayBuffer());
      if (sniff(tb)?.mime === "image/jpeg") {
        thumbKey = `${base}_thumb.jpg`;
        await putObject(thumbKey, tb, "image/jpeg");
        uploaded.push(thumbKey);
      }
    }
    const id = await save({
      storage_key: storageKey,
      thumb_key: thumbKey,
      mime_type: type.mime,
      original_name: file.name?.slice(0, 200) || null,
      size_bytes: file.size,
      width: int(form?.get("width")),
      height: int(form?.get("height")),
    });
    return { ok: true, id };
  } catch (e) {
    console.error("Upload failed", e);
    await deleteObjects(uploaded).catch(() => {});
    return { ok: false, error: "Upload failed. Please try again.", status: 500 };
  }
}
