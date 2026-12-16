import { apiUser, error, json } from "@/lib/api";
import { parseSessionInput, saveSession } from "@/lib/earnings";

/** Log a day (patients, hours, done/cancelled) or add a one-off shift. */
export async function POST(req: Request) {
  const { user, res } = await apiUser();
  if (!user) return res;

  const parsed = parseSessionInput(await req.json().catch(() => null));
  if (!parsed.ok) return error(parsed.error);

  const saved = await saveSession(user.id, parsed.data);
  return saved.ok ? json(saved.data) : error(saved.error);
}
