import { apiAdmin, error } from "@/lib/api";
import { getAdminUser, logAdminView } from "@/lib/admin";
import { getPad, getRecord } from "@/lib/patients";
import { prescriptionPdfResponse } from "@/lib/prescription-pdf";

/** Admin: a user's written prescription as a PDF, on their pad. */
export async function GET(req: Request, ctx: RouteContext<"/api/admin/users/[userId]/records/[recordId]/pdf">) {
  const { admin, res } = await apiAdmin();
  if (!admin) return res;
  const { userId, recordId } = await ctx.params;
  const [owner, record, pad] = await Promise.all([getAdminUser(userId), getRecord(userId, recordId), getPad(userId)]);
  if (!owner || !record || record.kind !== "prescription") return error("Prescription not found", 404);
  await logAdminView(admin, "open_prescription_pdf", userId, recordId);
  return prescriptionPdfResponse(req, record, pad, owner.name);
}
