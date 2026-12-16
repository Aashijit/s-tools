import { apiUser, error, json } from "@/lib/api";
import { deleteRecord, parseRecordInput, updateRecord } from "@/lib/patients";
import { deleteObjects } from "@/lib/storage";

export async function PATCH(req: Request, ctx: RouteContext<"/api/patient-records/[id]">) {
  const { user, res } = await apiUser();
  if (!user) return res;
  const { id } = await ctx.params;
  const body = await req.json().catch(() => null);
  const parsed = parseRecordInput(body);
  if (!parsed.ok) return error(parsed.error);
  const removeFileIds = Array.isArray(body?.removeFileIds) ? body.removeFileIds : [];
  const keys = await updateRecord(user.id, id, parsed.data, removeFileIds);
  if (keys === null) return error("Record not found", 404);
  await deleteObjects(keys).catch((e) => console.error("Storage cleanup failed", e));
  return json({ id });
}

export async function DELETE(_req: Request, ctx: RouteContext<"/api/patient-records/[id]">) {
  const { user, res } = await apiUser();
  if (!user) return res;
  const { id } = await ctx.params;
  const done = await deleteRecord(user.id, id);
  if (!done) return error("Record not found", 404);
  await deleteObjects(done.keys).catch((e) => console.error("Storage cleanup failed", e));
  return json({ ok: true, patientId: done.patientId });
}
