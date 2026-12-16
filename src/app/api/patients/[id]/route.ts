import { apiUser, error, json } from "@/lib/api";
import { deletePatient, parsePatientInput, updatePatient } from "@/lib/patients";
import { deleteObjects } from "@/lib/storage";

export async function PATCH(req: Request, ctx: RouteContext<"/api/patients/[id]">) {
  const { user, res } = await apiUser();
  if (!user) return res;
  const { id } = await ctx.params;
  const parsed = parsePatientInput(await req.json().catch(() => null));
  if (!parsed.ok) return error(parsed.error);
  if (!(await updatePatient(user.id, id, parsed.data))) return error("Patient not found", 404);
  return json({ id });
}

export async function DELETE(_req: Request, ctx: RouteContext<"/api/patients/[id]">) {
  const { user, res } = await apiUser();
  if (!user) return res;
  const { id } = await ctx.params;
  const keys = await deletePatient(user.id, id);
  if (keys === null) return error("Patient not found", 404);
  await deleteObjects(keys).catch((e) => console.error("Storage cleanup failed", e));
  return json({ ok: true });
}
