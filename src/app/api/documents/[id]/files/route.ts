import { apiUser, error, json } from "@/lib/api";
import { addFile, ownsDocument, reorderFiles } from "@/lib/documents";
import { handleUpload } from "@/lib/uploads";

/** Upload one page (photo or PDF), appended at the end. */
export async function POST(req: Request, ctx: RouteContext<"/api/documents/[id]/files">) {
  const { user, res } = await apiUser();
  if (!user) return res;
  const { id } = await ctx.params;
  if (!(await ownsDocument(user.id, id))) return error("Document not found", 404);

  const up = await handleUpload(req, `users/${user.id}/documents/${id}`, (file) => addFile(id, file));
  return up.ok ? json({ id: up.id }, 201) : error(up.error, up.status);
}

/** Set the page order: { order: [fileId, …] } */
export async function PUT(req: Request, ctx: RouteContext<"/api/documents/[id]/files">) {
  const { user, res } = await apiUser();
  if (!user) return res;
  const { id } = await ctx.params;
  const body = await req.json().catch(() => null);
  if (!Array.isArray(body?.order)) return error("Invalid order");
  if (!(await ownsDocument(user.id, id))) return error("Document not found", 404);
  await reorderFiles(user.id, id, body.order);
  return json({ ok: true });
}
