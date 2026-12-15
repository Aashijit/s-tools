import { apiUser, error, json } from "@/lib/api";
import { deleteDocument, parseDocumentInput, updateDocument } from "@/lib/documents";
import { deleteObjects } from "@/lib/storage";

export async function PATCH(req: Request, ctx: RouteContext<"/api/documents/[id]">) {
  const { user, res } = await apiUser();
  if (!user) return res;
  const { id } = await ctx.params;

  const body = await req.json().catch(() => null);
  const parsed = parseDocumentInput(body);
  if (!parsed.ok) return error(parsed.error);

  const removeFileIds = Array.isArray(body?.removeFileIds) ? body.removeFileIds : [];
  const keys = await updateDocument(user.id, id, parsed.data, removeFileIds);
  if (keys === null) return error("Document not found", 404);
  await deleteObjects(keys).catch((e) => console.error("Storage cleanup failed", e));
  return json({ id });
}

export async function DELETE(_req: Request, ctx: RouteContext<"/api/documents/[id]">) {
  const { user, res } = await apiUser();
  if (!user) return res;
  const { id } = await ctx.params;

  const keys = await deleteDocument(user.id, id);
  if (keys === null) return error("Document not found", 404);
  await deleteObjects(keys).catch((e) => console.error("Storage cleanup failed", e));
  return json({ ok: true });
}
