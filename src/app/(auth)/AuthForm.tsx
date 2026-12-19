"use client";

import Link from "next/link";
import { Suspense, useActionState, useState } from "react";
import { GoogleButton, GoogleError } from "./GoogleButton";
import { login, register, type AuthState } from "./actions";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(
    mode === "login" ? login : register,
    undefined,
  );
  const [show, setShow] = useState(false);

  return (
    <>
      <Suspense fallback={null}>
        <GoogleError />
      </Suspense>
      <GoogleButton label={mode === "login" ? "Continue with Google" : "Sign up with Google"} />
      <div className="my-6 flex items-center gap-3 text-sm text-mute" aria-hidden="true">
        <span className="h-px flex-1 bg-line" />
        or with email
        <span className="h-px flex-1 bg-line" />
      </div>
      <form action={action} className="space-y-4">
        {mode === "register" && (
          <div>
            <label htmlFor="name" className="field-label">Your name</label>
            <input id="name" name="name" className="input" autoComplete="name" required defaultValue={state?.name} />
          </div>
        )}
        <div>
          <label htmlFor="email" className="field-label">Email</label>
          <input
            id="email" name="email" type="email" inputMode="email" autoComplete="email"
            autoCapitalize="none" className="input" required defaultValue={state?.email}
          />
        </div>
        <div>
          <label htmlFor="password" className="field-label">Password</label>
          <div className="relative">
            <input
              id="password" name="password" type={show ? "text" : "password"}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              minLength={mode === "register" ? 8 : undefined}
              className="input pr-20" required
            />
            <button
              type="button" onClick={() => setShow((s) => !s)}
              className="absolute inset-y-0 right-2 my-auto h-10 rounded-xl px-3 text-sm font-semibold text-ink hover:bg-soft"
            >
              {show ? "Hide" : "Show"}
            </button>
          </div>
          {mode === "register" && <p className="field-hint">At least 8 characters.</p>}
        </div>

        {state?.error && (
          <p role="alert" className="rounded-2xl bg-sun-soft px-4 py-3 text-sm font-medium text-ink">
            {state.error}
          </p>
        )}

        <button type="submit" disabled={pending} className="btn btn-primary w-full">
          {pending ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}
        </button>

        <p className="pt-2 text-center text-sm text-mute">
          {mode === "login" ? "New here? " : "Already have an account? "}
          <Link href={mode === "login" ? "/register" : "/login"} className="font-semibold text-ink underline underline-offset-4">
            {mode === "login" ? "Create an account" : "Sign in"}
          </Link>
        </p>
      </form>
    </>
  );
}
