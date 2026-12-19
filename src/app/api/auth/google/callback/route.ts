import { cookies } from "next/headers";
import { createSession } from "@/lib/auth";
import { sqlOne } from "@/lib/db";
import { appOrigin, finishFlow, GOOGLE_FLOW_COOKIE, type GoogleFlow } from "@/lib/google";

/** Google redirects here. Verifies the flow, then signs in (or creates / links) the user. */
export async function GET(req: Request) {
  const origin = appOrigin(req);
  const fail = (reason: string) => Response.redirect(`${origin}/login?error=${reason}`, 303);

  const jar = await cookies();
  const raw = jar.get(GOOGLE_FLOW_COOKIE)?.value;
  jar.delete({ name: GOOGLE_FLOW_COOKIE, path: "/api/auth/google" });

  const params = new URL(req.url).searchParams;
  if (params.get("error")) return fail("google_cancelled"); // e.g. access_denied
  const code = params.get("code");
  let flow: GoogleFlow | null = null;
  try { flow = raw ? (JSON.parse(raw) as GoogleFlow) : null; } catch { /* treated as missing */ }
  if (!code || !flow || params.get("state") !== flow.state) return fail("google_failed");

  try {
    const profile = await finishFlow(req, code, flow);

    // 1) Already linked → 2) same verified email: link it → 3) new account without a password.
    const user =
      (await sqlOne<{ id: string }>("SELECT id FROM users WHERE google_sub = $1", [profile.sub])) ??
      (await sqlOne<{ id: string }>(
        "UPDATE users SET google_sub = $1 WHERE lower(email) = $2 AND google_sub IS NULL RETURNING id",
        [profile.sub, profile.email],
      )) ??
      (await sqlOne<{ id: string }>(
        `INSERT INTO users (email, name, google_sub) VALUES ($1, $2, $3)
         ON CONFLICT DO NOTHING RETURNING id`,
        [profile.email, profile.name, profile.sub],
      ));
    // Only reachable if the email belongs to an account linked to a different Google account.
    if (!user) return fail("google_conflict");

    await createSession(user.id);
    return Response.redirect(`${origin}/`, 303);
  } catch (err) {
    console.error("Google sign-in failed:", err);
    return fail("google_failed");
  }
}
