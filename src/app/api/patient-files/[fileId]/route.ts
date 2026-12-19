import { apiUser, error } from "@/lib/api";
import { fileResponse } from "@/lib/file-response";
import { getRecordFileForUser } from "@/lib/patients";

/** Streams a record's photo or PDF to its owner. ?thumb=1 for the small preview, ?download=1 to save. */
export async function GET(req: Request, ctx: RouteContext<"/api/patient-files/[fileId]">) {
  const { user, res } = await apiUser();
  if (!user) return res;
  const { fileId } = await ctx.params;
  const file = await getRecordFileForUser(user.id, fileId);
  if (!file) return error("Not found", 404);
  return fileResponse(req, file, "record");
}
