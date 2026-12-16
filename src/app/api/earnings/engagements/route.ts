import { apiUser, error, json } from "@/lib/api";
import { createEngagement, findConflicts, parseEngagementInput } from "@/lib/earnings";
import { todayISO } from "@/lib/format";

export async function POST(req: Request) {
  const { user, res } = await apiUser();
  if (!user) return res;

  const body = await req.json().catch(() => null);
  const today = todayISO();
  const parsed = parseEngagementInput(body, today);
  if (!parsed.ok) return error(parsed.error);

  // Overlapping bookings are allowed, but only after the user has seen them.
  if (body?.force !== true) {
    const conflicts = await findConflicts(user.id, parsed.data, today);
    if (conflicts.length) return json({ conflicts }, 409);
  }

  const id = await createEngagement(user.id, parsed.data);
  return json({ id }, 201);
}
