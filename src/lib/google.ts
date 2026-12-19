import "server-only";
import { createHash, randomBytes } from "node:crypto";

// Google sign-in (OpenID Connect, authorization code flow with PKCE).
// Docs: https://developers.google.com/identity/openid-connect/openid-connect

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const ISSUERS = ["https://accounts.google.com", "accounts.google.com"];

export const GOOGLE_FLOW_COOKIE = "sf_google_flow";

export type GoogleProfile = { sub: string; email: string; name: string };

export const googleConfigured = () =>
  Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

/** Public base URL. Behind a proxy the request URL may say http://app:3000, so prefer APP_URL. */
export const appOrigin = (req: Request) => process.env.APP_URL?.replace(/\/$/, "") || new URL(req.url).origin;

export const redirectUri = (req: Request) => `${appOrigin(req)}/api/auth/google/callback`;

const b64url = (buf: Buffer) => buf.toString("base64url");

/** Values kept in a short-lived cookie between the redirect to Google and the callback. */
export type GoogleFlow = { state: string; verifier: string; nonce: string };

export function startFlow(req: Request): { url: string; flow: GoogleFlow } {
  const flow: GoogleFlow = {
    state: b64url(randomBytes(24)),
    verifier: b64url(randomBytes(48)),
    nonce: b64url(randomBytes(24)),
  };
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: redirectUri(req),
    response_type: "code",
    scope: "openid email profile",
    state: flow.state,
    nonce: flow.nonce,
    code_challenge: b64url(createHash("sha256").update(flow.verifier).digest()),
    code_challenge_method: "S256",
    prompt: "select_account",
  });
  return { url: `${AUTH_URL}?${params}`, flow };
}

/**
 * Exchanges the code for tokens and returns the verified profile.
 * The ID token comes straight from Google's token endpoint over TLS, so per OIDC Core
 * §3.1.3.7 its signature need not be checked; we still validate its claims.
 */
export async function finishFlow(req: Request, code: string, flow: GoogleFlow): Promise<GoogleProfile> {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: redirectUri(req),
      grant_type: "authorization_code",
      code_verifier: flow.verifier,
    }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Google token exchange failed (${res.status})`);
  const { id_token } = (await res.json()) as { id_token?: string };
  if (!id_token) throw new Error("Google returned no ID token");

  const payload = JSON.parse(Buffer.from(id_token.split(".")[1] ?? "", "base64url").toString("utf8")) as {
    iss?: string; aud?: string; exp?: number; nonce?: string;
    sub?: string; email?: string; email_verified?: boolean | string; name?: string;
  };
  if (!ISSUERS.includes(payload.iss ?? "")) throw new Error("Wrong token issuer");
  if (payload.aud !== process.env.GOOGLE_CLIENT_ID) throw new Error("Wrong token audience");
  if (!payload.exp || payload.exp * 1000 < Date.now()) throw new Error("Token expired");
  if (payload.nonce !== flow.nonce) throw new Error("Nonce mismatch");
  if (!payload.sub || !payload.email) throw new Error("Token has no subject or email");
  if (payload.email_verified !== true && payload.email_verified !== "true") {
    throw new Error("Google email is not verified");
  }

  const email = payload.email.toLowerCase().slice(0, 200);
  const name = (payload.name?.trim() || email.split("@")[0]).slice(0, 80);
  return { sub: payload.sub, email, name };
}
