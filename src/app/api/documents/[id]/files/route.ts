import { randomUUID } from "node:crypto";
import { apiUser, error, json } from "@/lib/api";
import { addFile, ownsDocument, reorderFiles } from "@/lib/documents";
import { deleteObjects, putObject } from "@/lib/storage";

const MAX_BYTES = Number(process.env.MAX_UPLOAD_MB || 25) * 1024 * 1024;

/** Identify the real file type from its first bytes (never trust the client). */
function sniff(b: Uint8Array): { mime: string; ext: string } | null {
  const ascii = (from: number, to: number) => String.fromCharCode(...b.subarray(from, to));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { mime: "image/jpeg", ext: "jpg" };
  if (b[0] === 0x89 && ascii(1, 4) === "PNG") return { mime: "image/png", ext: "png" };
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return { mime: "image/webp", ext: "webp" };
  if (ascii(0, 5) === "%PDF-") return { mime: "application/pdf", ext: "pdf" };
  return null;
}

const int = (v: FormDataEntryValue | null) => {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
};

/** Upload one page (photo or PDF), appended at the end. */
export async function POST(req: Request, ctx: RouteContext<"/api/documents/[id]/files">) {
  const { user, res } = await apiUser();
  if (!user) return res;
  const { id } = await ctx.params;
  if (!(await ownsDocument(user.id, id))) return error("Document not found", 404);

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return error("No file received");
  if (file.size === 0) return error("The file is empty");
  if (file.size > MAX_BYTES) return error(`Files can be at most ${MAX_BYTES / 1024 / 1024} MB`);

  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = sniff(bytes);
  if (!type) return error("Only photos (JPEG, PNG, WebP) and PDF files are supported");

  const base = `users/${user.id}/documents/${id}/${randomUUID()}`;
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
    const fileId = await addFile(id, {
      storage_key: storageKey,
      thumb_key: thumbKey,
      mime_type: type.mime,
      original_name: file.name?.slice(0, 200) || null,
      size_bytes: file.size,
      width: int(form!.get("width")),
      height: int(form!.get("height")),
    });
    return json({ id: fileId }, 201);
  } catch (e) {
    console.error("Upload failed", e);
    await deleteObjects(uploaded).catch(() => {});
    return error("Upload failed. Please try again.", 500);
  }
}

/** Set the page order: { order: [fileId, …] } */
export async function PUT(req: Request, ctx: RouteContext<"/api/documents/[id]/files">) {
  const { user, res } = await apiUser();
  if (!user) return res;
  const { id } = await ctx.params;
  const body = await req.json().catch(() => null);
  if (!Array.isArray(body?.order)) return error("Invalid order");
  if (!(await ownsDocument(user.id, id))) return error("Document not found", 404);
  await reorderFiles(user.id, id, body.order);
  return json({ ok: true });
}
