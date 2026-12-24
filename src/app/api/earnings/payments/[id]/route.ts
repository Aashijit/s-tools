import { apiUser, error, json } from "@/lib/api";
import { deletePayment } from "@/lib/earnings";

export async function DELETE(_req: Request, ctx: RouteContext<"/api/earnings/payments/[id]">) {
  const { user, res } = await apiUser();
  if (!user) return res;
  const { id } = await ctx.params;
  return (await deletePayment(user.id, id)) ? json({ ok: true }) : error("Payment not found", 404);
}
