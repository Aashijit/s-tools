import { apiUser, error, json } from "@/lib/api";
import { addRecordFile, ownsRecord, reorderRecordFiles } from "@/lib/patients";
import { handleUpload } from "@/lib/uploads";

/** Upload one photo or PDF to a record, appended at the end. */
export async function POST(req: Request, ctx: RouteContext<"/api/patient-records/[id]/files">) {
  const { user, res } = await apiUser();
  if (!user) return res;
  const { id } = await ctx.params;
  if (!(await ownsRecord(user.id, id))) return error("Record not found", 404);

  const up = await handleUpload(req, `users/${user.id}/patient-records/${id}`, (file) => addRecordFile(id, file));
  return up.ok ? json({ id: up.id }, 201) : error(up.error, up.status);
}

/** Set the page order: { order: [fileId, …] } */
export async function PUT(req: Request, ctx: RouteContext<"/api/patient-records/[id]/files">) {
  const { user, res } = await apiUser();
  if (!user) return res;
  const { id } = await ctx.params;
  const body = await req.json().catch(() => null);
  if (!Array.isArray(body?.order)) return error("Invalid order");
  if (!(await ownsRecord(user.id, id))) return error("Record not found", 404);
  await reorderRecordFiles(user.id, id, body.order);
  return json({ ok: true });
}
