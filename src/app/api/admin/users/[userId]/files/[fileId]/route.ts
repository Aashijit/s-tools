import { apiAdmin, error } from "@/lib/api";
import { logAdminView } from "@/lib/admin";
import { getFileForUser } from "@/lib/documents";
import { fileResponse } from "@/lib/file-response";

/** Admin: a user's document page. Thumbnails aren't logged (the page that shows them is). */
export async function GET(req: Request, ctx: RouteContext<"/api/admin/users/[userId]/files/[fileId]">) {
  const { admin, res } = await apiAdmin();
  if (!admin) return res;
  const { userId, fileId } = await ctx.params;
  const file = await getFileForUser(userId, fileId);
  if (!file) return error("Not found", 404);
  if (new URL(req.url).searchParams.get("thumb") !== "1") await logAdminView(admin, "open_file", userId, fileId);
  return fileResponse(req, file, "document");
}
