import { addShiftAsAdmin, getAdminUser } from "@/lib/admin";
import { apiAdmin, error, json } from "@/lib/api";
import { parseSessionInput } from "@/lib/earnings";

/** Admin: adds a planned one-off shift to one of the user's engagements. */
export async function POST(req: Request, ctx: RouteContext<"/api/admin/users/[userId]/shifts">) {
  const { admin, res } = await apiAdmin();
  if (!admin) return res;
  const { userId } = await ctx.params;
  if (!(await getAdminUser(userId))) return error("Not found", 404);

  const parsed = parseSessionInput(await req.json().catch(() => null));
  if (!parsed.ok) return error(parsed.error);
  const saved = await addShiftAsAdmin(admin, userId, parsed.data);
  return saved.ok ? json(saved.data, 201) : error(saved.error);
}
