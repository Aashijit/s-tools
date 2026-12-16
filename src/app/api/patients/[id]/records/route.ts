import { apiUser, error, json } from "@/lib/api";
import { createRecord, parseRecordInput } from "@/lib/patients";

/** Log a visit for a patient: photos (uploaded next) or a written prescription. */
export async function POST(req: Request, ctx: RouteContext<"/api/patients/[id]/records">) {
  const { user, res } = await apiUser();
  if (!user) return res;
  const { id } = await ctx.params;
  const parsed = parseRecordInput(await req.json().catch(() => null));
  if (!parsed.ok) return error(parsed.error);
  const recordId = await createRecord(user.id, id, parsed.data);
  if (!recordId) return error("Patient not found", 404);
  return json({ id: recordId }, 201);
}
