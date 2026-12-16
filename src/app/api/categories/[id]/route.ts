import { apiUser, error, json } from "@/lib/api";
import { deleteCategory } from "@/lib/documents";

/** Deletes one of the user's categories; its documents move to "Other". */
export async function DELETE(_req: Request, ctx: RouteContext<"/api/categories/[id]">) {
  const { user, res } = await apiUser();
  if (!user) return res;
  const { id } = await ctx.params;
  return (await deleteCategory(user.id, id)) ? json({ ok: true }) : error("Category not found", 404);
}
