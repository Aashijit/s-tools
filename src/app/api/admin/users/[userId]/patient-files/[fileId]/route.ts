import { apiAdmin, error } from "@/lib/api";
import { logAdminView } from "@/lib/admin";
import { fileResponse } from "@/lib/file-response";
import { getRecordFileForUser } from "@/lib/patients";

/** Admin: a page of a user's patient record. Thumbnails aren't logged (the page that shows them is). */
export async function GET(req: Request, ctx: RouteContext<"/api/admin/users/[userId]/patient-files/[fileId]">) {
  const { admin, res } = await apiAdmin();
  if (!admin) return res;
  const { userId, fileId } = await ctx.params;
  const file = await getRecordFileForUser(userId, fileId);
  if (!file) return error("Not found", 404);
  if (new URL(req.url).searchParams.get("thumb") !== "1") await logAdminView(admin, "open_record_file", userId, fileId);
  return fileResponse(req, file, "record");
}
