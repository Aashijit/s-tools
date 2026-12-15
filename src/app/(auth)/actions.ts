"use server";

import { redirect } from "next/navigation";
import { createSession, destroySession, hashPassword, verifyPassword } from "@/lib/auth";
import { sqlOne } from "@/lib/db";

export type AuthState = { error?: string; email?: string; name?: string } | undefined;

// Used to keep timing similar whether or not the email exists.
const DUMMY_HASH = "$2b$12$CPL1qjEk4/V7lxjgQp2hn.BgYyFdp2dALGh2JCoQn8i9k89ish0g2";

const clean = (v: FormDataEntryValue | null) => (typeof v === "string" ? v.trim() : "");

export async function login(_: AuthState, form: FormData): Promise<AuthState> {
  const email = clean(form.get("email")).toLowerCase();
  const password = typeof form.get("password") === "string" ? (form.get("password") as string) : "";
  if (!email || !password) return { error: "Enter your email and password", email };

  const user = await sqlOne<{ id: string; password_hash: string }>(
    "SELECT id, password_hash FROM users WHERE lower(email) = $1",
    [email],
  );
  const ok = await verifyPassword(password, user?.password_hash ?? DUMMY_HASH);
  if (!user || !ok) return { error: "That email and password don’t match", email };

  await createSession(user.id);
  redirect("/");
}

export async function register(_: AuthState, form: FormData): Promise<AuthState> {
  const name = clean(form.get("name")).slice(0, 80);
  const email = clean(form.get("email")).toLowerCase().slice(0, 200);
  const password = typeof form.get("password") === "string" ? (form.get("password") as string) : "";

  if (!name) return { error: "Please tell us your name", email, name };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Please enter a valid email", email, name };
  if (password.length < 8) return { error: "Password must be at least 8 characters", email, name };
  if (password.length > 200) return { error: "Password is too long", email, name };

  const user = await sqlOne<{ id: string }>(
    `INSERT INTO users (email, name, password_hash) VALUES ($1, $2, $3)
     ON CONFLICT ((lower(email))) DO NOTHING RETURNING id`,
    [email, name, await hashPassword(password)],
  );
  if (!user) return { error: "An account with this email already exists", email, name };

  await createSession(user.id);
  redirect("/");
}

export async function logout() {
  await destroySession();
  redirect("/login");
}
