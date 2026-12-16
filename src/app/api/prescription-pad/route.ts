import { apiUser, json } from "@/lib/api";
import { parsePadInput, savePad } from "@/lib/patients";

export async function PUT(req: Request) {
  const { user, res } = await apiUser();
  if (!user) return res;
  await savePad(user.id, parsePadInput(await req.json().catch(() => null)));
  return json({ ok: true });
}
