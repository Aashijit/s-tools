import { NextResponse, type NextRequest } from "next/server";
import { isAdminSession } from "@/lib/auth";

// Optimistic check (cookie present?) for most pages: real session validation happens
// on the server next to the data. /admin is also checked against the database here.
const PUBLIC = ["/login", "/register"];

export async function proxy(req: NextRequest) {
  const hasSession = req.cookies.has("sf_session");
  const isPublic = PUBLIC.includes(req.nextUrl.pathname);

  if (!hasSession && !isPublic) {
    return NextResponse.redirect(new URL("/login", req.url));
  }
  // Admin pages: a real 404 for non-admins before anything renders (pages check again).
  const path = req.nextUrl.pathname;
  if ((path === "/admin" || path.startsWith("/admin/")) && !(await isAdminSession(req.cookies.get("sf_session")?.value))) {
    return NextResponse.rewrite(new URL("/_not-found-admin", req.url), { status: 404 });
  }
  if (hasSession && isPublic) {
    return NextResponse.redirect(new URL("/", req.url));
  }
  return NextResponse.next();
}

export const config = {
  // Skip API routes (they return 401 themselves), Next internals and static files.
  matcher: ["/((?!api|_next/static|_next/image|icon.svg|manifest.webmanifest|.*\\.(?:png|jpg|svg|ico)$).*)"],
};
