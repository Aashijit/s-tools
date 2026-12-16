import { apiUser, error, json } from "@/lib/api";
import {
  deleteEngagement, findConflicts, parseEngagementInput, setArchived, updateEngagement,
} from "@/lib/earnings";
import { todayISO } from "@/lib/format";

export async function PATCH(req: Request, ctx: RouteContext<"/api/earnings/engagements/[id]">) {
  const { user, res } = await apiUser();
  if (!user) return res;
  const { id } = await ctx.params;
  const body = await req.json().catch(() => null);

  // Archive / restore only.
  if (body && typeof body.archived === "boolean" && Object.keys(body).length === 1) {
    return (await setArchived(user.id, id, body.archived)) ? json({ id }) : error("Engagement not found", 404);
  }

  const today = todayISO();
  const parsed = parseEngagementInput(body, today);
  if (!parsed.ok) return error(parsed.error);

  if (body?.force !== true) {
    const conflicts = await findConflicts(user.id, parsed.data, today, id);
    if (conflicts.length) return json({ conflicts }, 409);
  }

  const ok = await updateEngagement(user.id, id, parsed.data, today);
  return ok ? json({ id }) : error("Engagement not found", 404);
}

export async function DELETE(_req: Request, ctx: RouteContext<"/api/earnings/engagements/[id]">) {
  const { user, res } = await apiUser();
  if (!user) return res;
  const { id } = await ctx.params;
  return (await deleteEngagement(user.id, id)) ? json({ ok: true }) : error("Engagement not found", 404);
}
