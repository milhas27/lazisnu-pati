"use client";

import { useActionState } from "react";
import { UserIcon } from "@/components/ui/icons";
import { signInAdmin } from "@/lib/supabase/actions";

const initialLoginActionState = { kind: "idle", message: "" } as const;

const inputClass =
  "h-12 w-full rounded-lg border border-line bg-white px-4 text-base text-ink placeholder:text-muted/70 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20";

export function LoginForm() {
  const [state, formAction, pending] = useActionState(signInAdmin, initialLoginActionState);

  return (
    <form action={formAction} className="space-y-5">
      <div className="space-y-2">
        <label htmlFor="login-email" className="block font-heading text-sm font-semibold text-brand-dark">
          Email Admin
        </label>
        <input
          id="login-email"
          name="email"
          type="email"
          autoComplete="username"
          required
          placeholder="nama@email.com"
          className={inputClass}
        />
      </div>

      <div className="space-y-2">
        <label htmlFor="login-password" className="block font-heading text-sm font-semibold text-brand-dark">
          Password
        </label>
        <input
          id="login-password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className={inputClass}
        />
      </div>

      {state.message ? (
        <p
          role={state.kind === "error" ? "alert" : "status"}
          className={`rounded-lg border px-4 py-3 text-sm leading-6 ${
            state.kind === "error"
              ? "border-red-300 bg-red-50 text-red-900"
              : "border-accent/40 bg-amber-50 text-ink"
          }`}
        >
          {state.message}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-brand font-heading text-sm font-semibold text-white transition hover:bg-brand-dark disabled:cursor-wait disabled:opacity-60"
      >
        <UserIcon className="size-4" />
        {pending ? "Memeriksa..." : "Masuk"}
      </button>
    </form>
  );
}
