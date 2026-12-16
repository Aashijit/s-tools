import { apiUser, error } from "@/lib/api";
import { getRecordFileForUser } from "@/lib/patients";
import { getObject } from "@/lib/storage";

/** Streams a record's photo or PDF to its owner. ?thumb=1 for the small preview, ?download=1 to save. */
export async function GET(req: Request, ctx: RouteContext<"/api/patient-files/[fileId]">) {
  const { user, res } = await apiUser();
  if (!user) return res;
  const { fileId } = await ctx.params;
  const file = await getRecordFileForUser(user.id, fileId);
  if (!file) return error("Not found", 404);

  const url = new URL(req.url);
  const wantThumb = url.searchParams.get("thumb") === "1" && file.thumb_key;
  try {
    const obj = await getObject(wantThumb ? file.thumb_key! : file.storage_key);
    const name = (file.original_name || "record").replace(/[^\w.\- ]+/g, "_");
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
