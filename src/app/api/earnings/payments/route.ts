import { apiUser, error, json } from "@/lib/api";
import { parsePaymentInput, savePayment } from "@/lib/earnings";
import { todayISO } from "@/lib/format";

/** Records a payment received, or updates one when an id is given. */
export async function POST(req: Request) {
  const { user, res } = await apiUser();
  if (!user) return res;

  const parsed = parsePaymentInput(await req.json().catch(() => null), todayISO());
  if (!parsed.ok) return error(parsed.error);

  const saved = await savePayment(user.id, parsed.data);
  return saved.ok ? json(saved.data) : error(saved.error, 404);
}
