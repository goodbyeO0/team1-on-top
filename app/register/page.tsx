"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { FieldError } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { HOME_FOR, useSession } from "@/lib/session";

type Errors = Partial<Record<"displayName" | "username" | "password" | "form", string>>;

function validate(displayName: string, username: string, password: string): Errors {
  const e: Errors = {};
  if (!displayName.trim()) e.displayName = "Enter your name.";
  else if (displayName.trim().length > 80) e.displayName = "Use 80 characters or fewer.";
  if (!/^[a-zA-Z0-9._-]{3,40}$/.test(username)) e.username = "Use 3–40 letters, digits, dots, underscores or hyphens.";
  if (password.length < 8 || password.length > 128) e.password = "Use 8–128 characters.";
  return e;
}

export default function RegisterPage() {
  const router = useRouter();
  const { me, loading, setMe } = useSession();
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const usernameRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const focusField = (k: "displayName" | "username" | "password") =>
    ({ displayName: nameRef, username: usernameRef, password: passwordRef })[k].current?.focus();

  useEffect(() => {
    if (!loading && me) router.replace(HOME_FOR[me.role]);
  }, [loading, me, router]);

  async function onSubmit(ev: FormEvent) {
    ev.preventDefault();
    const e = validate(displayName, username, password);
    setErrors(e);
    const first = (["displayName", "username", "password"] as const).find((k) => e[k]);
    if (first) {
      focusField(first);
      return;
    }
    setBusy(true);
    try {
      const actor = await api.register(displayName.trim(), username.trim(), password);
      setMe(actor);
      router.replace("/");
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setErrors({ username: "That username is taken. Try another." });
        focusField("username");
      } else {
        setErrors({ form: err instanceof ApiError ? err.message : "Something went wrong. Please try again." });
      }
    } finally {
      setBusy(false);
    }
  }

  const fieldProps = (k: "displayName" | "username" | "password") => ({
    "aria-invalid": !!errors[k],
    "aria-describedby": errors[k] ? `${k}-error` : `${k}-help`,
  });

  return (
    <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-5 sm:p-8">
      <h1 className="text-2xl font-bold tracking-tight">Create a customer account</h1>
      <p className="mt-1 text-sm text-slate-600">You&apos;ll get one demo car policy so you can try reporting an incident.</p>

      <form onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
        {errors.form && (
          <p role="alert" className="rounded-lg border border-rose-300 bg-rose-50 p-3 text-sm text-rose-900">
            {errors.form}
          </p>
        )}
        <div>
          <label htmlFor="displayName" className="label">
            Display name
          </label>
          <input id="displayName" ref={nameRef} className="input" autoComplete="name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} {...fieldProps("displayName")} />
          <p id="displayName-help" className="sr-only">
            For example Demo River
          </p>
          <FieldError id="displayName-error" message={errors.displayName} />
        </div>
        <div>
          <label htmlFor="username" className="label">
            Username
          </label>
          <input id="username" ref={usernameRef} className="input" autoComplete="username" autoCapitalize="none" spellCheck={false} value={username} onChange={(e) => setUsername(e.target.value)} {...fieldProps("username")} />
          <p id="username-help" className="mt-1 text-xs text-slate-500">
            3–40 letters, digits, dots, underscores or hyphens.
          </p>
          <FieldError id="username-error" message={errors.username} />
        </div>
        <div>
          <label htmlFor="password" className="label">
            Password
          </label>
          <input id="password" ref={passwordRef} type="password" className="input" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} {...fieldProps("password")} />
          <p id="password-help" className="mt-1 text-xs text-slate-500">
            At least 8 characters.
          </p>
          <FieldError id="password-error" message={errors.password} />
        </div>
        <button type="submit" className="btn-primary w-full" disabled={busy}>
          {busy ? "Creating account…" : "Create account"}
        </button>
      </form>
      <p className="mt-6 text-sm text-slate-600">
        Already have an account?{" "}
        <Link href="/login" className="link">
          Sign in
        </Link>
      </p>
    </div>
  );
}
