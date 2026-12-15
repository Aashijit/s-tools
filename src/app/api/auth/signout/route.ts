import { destroySession } from "@/lib/auth";

/** Clears the session cookie (also used when a stale cookie is detected). */
export async function GET(req: Request) {
  await destroySession();
  return Response.redirect(new URL("/login", req.url), 303);
}
