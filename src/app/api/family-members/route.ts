import { apiUser, error, json } from "@/lib/api";
import { createMember, parseMemberInput } from "@/lib/documents";

export async function POST(req: Request) {
  const { user, res } = await apiUser();
  if (!user) return res;
  const parsed = parseMemberInput(await req.json().catch(() => null));
  if (!parsed.ok) return error(parsed.error);
  return json(await createMember(user.id, parsed.name, parsed.relation), 201);
}
