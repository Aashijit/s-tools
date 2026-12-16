import { apiUser, error, json } from "@/lib/api";
import { deleteMember } from "@/lib/documents";

export async function DELETE(_req: Request, ctx: RouteContext<"/api/family-members/[id]">) {
  const { user, res } = await apiUser();
  if (!user) return res;
  const { id } = await ctx.params;
  return (await deleteMember(user.id, id)) ? json({ ok: true }) : error("Family member not found", 404);
}
