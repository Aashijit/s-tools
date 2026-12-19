import { apiUser, error } from "@/lib/api";
import { getPad, getRecord } from "@/lib/patients";
import { prescriptionPdfResponse } from "@/lib/prescription-pdf";

/** The written prescription as a PDF, on the doctor's pad. ?download=1 to save. */
export async function GET(req: Request, ctx: RouteContext<"/api/patient-records/[id]/pdf">) {
  const { user, res } = await apiUser();
  if (!user) return res;
  const { id } = await ctx.params;
  const [record, pad] = await Promise.all([getRecord(user.id, id), getPad(user.id)]);
  if (!record || record.kind !== "prescription") return error("Prescription not found", 404);
  return prescriptionPdfResponse(req, record, pad, user.name);
}
