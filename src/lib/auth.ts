import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { sql, sqlOne } from "./db";

export const SESSION_COOKIE = "sf_session";
const SESSION_DAYS = 30;

export type User = { id: string; email: string; name: string; is_admin: boolean };

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function hashPassword(password: string) {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}

export async function createSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_DAYS * 864e5);
  const ua = (await headers()).get("user-agent")?.slice(0, 300) ?? null;
  await sql(
    "INSERT INTO sessions (token_hash, user_id, expires_at, user_agent) VALUES ($1, $2, $3, $4)",
    [hashToken(token), userId, expires, ua],
  );
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await sql("DELETE FROM sessions WHERE token_hash = $1", [hashToken(token)]);
  jar.delete(SESSION_COOKIE);
}

/** The signed-in user, or null. Deduplicated per request. */
export const getCurrentUser = cache(async (): Promise<User | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return sqlOne<User>(
    `SELECT u.id, u.email, u.name, u.is_admin
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [hashToken(token)],
  );
});

/** For pages / server components: redirects to /login when signed out. */
export async function requireUser(): Promise<User> {
  const user = await getCurrentUser();
  // Stale/expired cookie: clear it via the sign-out route, then land on /login.
  if (!user) redirect("/api/auth/signout");
  return user;
}

/** For the proxy: is this session token an admin's? Uses no request APIs. */
export async function isAdminSession(token: string | undefined) {
  if (!token) return false;
  const row = await sqlOne<{ is_admin: boolean }>(
    `SELECT u.is_admin FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [hashToken(token)],
  );
  return row?.is_admin === true;
}

/** For admin pages: a plain 404 for everyone else, so the area isn't advertised. */
export async function requireAdmin(): Promise<User> {
  const user = await requireUser();
  if (!user.is_admin) notFound();
  return user;
}
