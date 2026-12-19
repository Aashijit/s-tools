import "server-only";
import { getCurrentUser } from "./auth";

export const json = (data: unknown, status = 200) => Response.json(data, { status });
export const error = (message: string, status = 400) => Response.json({ error: message }, { status });

/** Returns the signed-in user, or a 401 Response to return immediately. */
export async function apiUser() {
  const user = await getCurrentUser();
  return user ? { user, res: null } : { user: null, res: error("Please sign in again", 401) };
}

/** Like apiUser, but only for admins (others get a 404). */
export async function apiAdmin() {
  const { user, res } = await apiUser();
  if (!user) return { admin: null, res };
  return user.is_admin ? { admin: user, res: null } : { admin: null, res: error("Not found", 404) };
}
