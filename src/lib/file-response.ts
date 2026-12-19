import "server-only";
import { error } from "./api";
import { getObject } from "./storage";

type StoredFile = { storage_key: string; thumb_key: string | null; mime_type: string; original_name: string | null };

/** Streams a stored file. ?thumb=1 for the small preview, ?download=1 to save. */
export async function fileResponse(req: Request, file: StoredFile, fallbackName: string) {
  const url = new URL(req.url);
  const wantThumb = url.searchParams.get("thumb") === "1" && file.thumb_key;
  try {
    const obj = await getObject(wantThumb ? file.thumb_key! : file.storage_key);
    const name = (file.original_name || fallbackName).replace(/[^\w.\- ]+/g, "_");
    const headers = new Headers({
      "Content-Type": wantThumb ? "image/jpeg" : file.mime_type,
      "Cache-Control": "private, max-age=86400, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": `${url.searchParams.get("download") === "1" ? "attachment" : "inline"}; filename="${name}"`,
    });
    if (obj.ContentLength) headers.set("Content-Length", String(obj.ContentLength));
    return new Response(obj.Body!.transformToWebStream(), { headers });
  } catch (e) {
    console.error("Read failed", e);
    return error("File unavailable", 502);
  }
}
