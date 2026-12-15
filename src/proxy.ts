import { NextResponse, type NextRequest } from "next/server";

// Optimistic check only (cookie present?). Real session validation happens
// on the server next to the data (pages and API routes).
const PUBLIC = ["/login", "/register"];

export function proxy(req: NextRequest) {
  const hasSession = req.cookies.has("sf_session");
  const isPublic = PUBLIC.includes(req.nextUrl.pathname);

  if (!hasSession && !isPublic) {
    return NextResponse.redirect(new URL("/login", req.url));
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
