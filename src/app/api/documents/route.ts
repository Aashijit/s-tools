import { apiUser, error, json } from "@/lib/api";
import { createDocument, parseDocumentInput } from "@/lib/documents";

export async function POST(req: Request) {
  const { user, res } = await apiUser();
  if (!user) return res;

  const parsed = parseDocumentInput(await req.json().catch(() => null));
  if (!parsed.ok) return error(parsed.error);

  const id = await createDocument(user.id, parsed.data);
  return json({ id }, 201);
}
