import { cookies } from "next/headers";
import { appOrigin, GOOGLE_FLOW_COOKIE, googleConfigured, startFlow } from "@/lib/google";

/** Starts Google sign-in: remembers state/PKCE/nonce in a short-lived cookie, then redirects to Google. */
export async function GET(req: Request) {
  if (!googleConfigured()) {
    return Response.redirect(`${appOrigin(req)}/login?error=google_unavailable`, 303);
  }
  const { url, flow } = startFlow(req);
  (await cookies()).set(GOOGLE_FLOW_COOKIE, JSON.stringify(flow), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax", // sent on Google's top-level redirect back to us
    path: "/api/auth/google",
    maxAge: 600,
  });
  return Response.redirect(url, 303);
}
