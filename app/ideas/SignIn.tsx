"use client";

import { useActionState } from "react";
import { signIn } from "./actions";

export default function SignIn({ name, ready }: { name: string; ready: boolean }) {
  const [problem, action, busy] = useActionState(signIn, "");
  return (
    <div className="mx-auto max-w-sm py-10">
      <h1 className="font-serif text-4xl tracking-tight">{name}</h1>
      <p className="mt-3 text-muted">{ready ? "This page is private." : "This page is private, and sign-in isn’t set up yet."}</p>
      {ready && (
        <form action={action} className="mt-8">
          <label htmlFor="password">Password</label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            aria-describedby="problem"
            className="mt-2 block min-h-12 w-full rounded-xl border border-foreground/40 bg-surface px-4"
          />
          <p id="problem" role="alert" className="mt-3 min-h-8 text-[#ffb070]">
            {problem}
          </p>
          <button
            disabled={busy}
            className="mt-2 min-h-12 cursor-pointer rounded-full bg-accent-bright px-7 text-[#05212a] transition-colors hover:bg-foreground disabled:cursor-default disabled:opacity-60"
          >
            {busy ? "Signing in…" : "Sign in"}
          </button>
        </form>
      )}
    </div>
  );
}
