import { apiUser, error, json } from "@/lib/api";
import { deleteSession } from "@/lib/earnings";

/** Removes a one-off shift, or resets a planned day back to its weekly slot. */
export async function DELETE(_req: Request, ctx: RouteContext<"/api/earnings/sessions/[id]">) {
  const { user, res } = await apiUser();
  if (!user) return res;
  const { id } = await ctx.params;
  return (await deleteSession(user.id, id)) ? json({ ok: true }) : error("Session not found", 404);
}
