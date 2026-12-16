import { apiUser, error } from "@/lib/api";
import { getPad, getRecord } from "@/lib/patients";
import { prescriptionFileName } from "@/lib/patients-core";
import { prescriptionPdf } from "@/lib/prescription-pdf";

/** The written prescription as a PDF, on the doctor's pad. ?download=1 to save. */
export async function GET(req: Request, ctx: RouteContext<"/api/patient-records/[id]/pdf">) {
  const { user, res } = await apiUser();
  if (!user) return res;
  const { id } = await ctx.params;
  const [record, pad] = await Promise.all([getRecord(user.id, id), getPad(user.id)]);
  if (!record || record.kind !== "prescription") return error("Prescription not found", 404);

  const bytes = await prescriptionPdf(record, pad, user.name);
  const download = new URL(req.url).searchParams.get("download") === "1";
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Length": String(bytes.length),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${prescriptionFileName(record)}"`,
    },
  });
}
