import { apiUser, error, json } from "@/lib/api";
import { createPatient, listPatients, parsePatientInput } from "@/lib/patients";

/** Search for the patient picker: ?q=name or phone */
export async function GET(req: Request) {
  const { user, res } = await apiUser();
  if (!user) return res;
  const q = new URL(req.url).searchParams.get("q") ?? "";
  const { items } = await listPatients(user.id, q.slice(0, 100), 20);
  return json({ items });
}

export async function POST(req: Request) {
  const { user, res } = await apiUser();
  if (!user) return res;
  const parsed = parsePatientInput(await req.json().catch(() => null));
  if (!parsed.ok) return error(parsed.error);
  return json(await createPatient(user.id, parsed.data), 201);
}
