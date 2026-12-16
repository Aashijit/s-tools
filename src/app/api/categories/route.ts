import { apiUser, error, json } from "@/lib/api";
import { CATEGORIES } from "@/lib/constants";
import { createCategory } from "@/lib/documents";

/** Adds a category of the user's own. Returns { value, label } ready for a picker. */
export async function POST(req: Request) {
  const { user, res } = await apiUser();
  if (!user) return res;
  const body = await req.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim().replace(/\s+/g, " ").slice(0, 40) : "";
  if (!name) return error("Please name the category");

  // Typing an existing built-in name just picks that one.
  const builtin = CATEGORIES.find((c) => c.label.toLowerCase() === name.toLowerCase());
  if (builtin) return json({ value: builtin.value, label: builtin.label, builtin: true });

  const c = await createCategory(user.id, name);
  return json({ value: c.id, label: c.name }, 201);
}
