import { apiUser, error } from "@/lib/api";
import { getFileForUser } from "@/lib/documents";
import { fileResponse } from "@/lib/file-response";

/** Streams a page to its owner. ?thumb=1 for the small preview, ?download=1 to save. */
export async function GET(req: Request, ctx: RouteContext<"/api/files/[fileId]">) {
  const { user, res } = await apiUser();
  if (!user) return res;
  const { fileId } = await ctx.params;
  const file = await getFileForUser(user.id, fileId);
  if (!file) return error("Not found", 404);
  return fileResponse(req, file, "document");
}
