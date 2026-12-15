"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { api, USE_MOCKS } from "@/lib/api";
import { HOME_FOR, useSession } from "@/lib/session";

const DEMO_ACCOUNTS = [
  { who: "Demo Father", role: "Customer", username: "father", password: "FatherDemo1!" },
  { who: "Demo Neighbour", role: "Customer", username: "neighbour", password: "NeighbourDemo2!" },
  { who: "Officer Blue", role: "Claims officer", username: "officer.blue", password: "BlueDemo1!" },
  { who: "Officer Green", role: "Claims officer", username: "officer.green", password: "GreenDemo2!" },
  { who: "Demo Glass & Body", role: "Garage", username: "garage.glass", password: "GlassDemo1!" },
  { who: "Demo Repairs", role: "Garage", username: "garage.repair", password: "RepairDemo2!" },
];

export default function LoginPage() {
  const router = useRouter();
  const { me, loading, setMe } = useSession();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loading && me) router.replace(HOME_FOR[me.role]);
  }, [loading, me, router]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const actor = await api.login(username.trim(), password);
      setMe(actor);
      router.replace(HOME_FOR[actor.role]);
    } catch {
      // One generic message for every failure (never say which part was wrong).
      setError("Username or password is incorrect.");
      setPassword("");
    } finally {
      setBusy(false);
    }
  }

  function fill(u: string, p: string) {
    setUsername(u);
    setPassword(p);
    setError("");
  }

  return (
    <div className="mx-auto grid max-w-5xl gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-start">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-8">
        <h1 className="text-2xl font-bold tracking-tight">Sign in</h1>
        <p className="mt-1 text-sm text-slate-600">Report an incident, follow your claim, or work the claims queue.</p>

        <form onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
          {error && (
            <p role="alert" className="rounded-lg border border-rose-300 bg-rose-50 p-3 text-sm text-rose-900">
              {error}
            </p>
          )}
          <div>
            <label htmlFor="username" className="label">
              Username
            </label>
            <input
              id="username"
              className="input"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
          </div>
          <div>
            <label htmlFor="password" className="label">
              Password
            </label>
            <input
              id="password"
              type="password"
              className="input"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          <button type="submit" className="btn-primary w-full" disabled={busy || !username.trim() || !password}>
            {busy ? "Signing in…" : "Sign in"}
          </button>
        </form>

        <p className="mt-6 text-sm text-slate-600">
          New customer?{" "}
          <Link href="/register" className="link">
            Create an account
          </Link>
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-slate-100/60 p-5 sm:p-6">
        <h2 className="font-semibold">Demo accounts</h2>
        <p className="mt-1 text-sm text-slate-600">Fictional accounts for this local demo. Tap one to fill the form.</p>
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {DEMO_ACCOUNTS.map((a) => (
            <li key={a.username}>
              <button
                type="button"
                onClick={() => fill(a.username, a.password)}
                className="flex w-full min-w-0 flex-col items-start rounded-lg border border-slate-200 bg-white p-3 text-left hover:border-teal-600"
              >
                <span className="text-sm font-semibold text-slate-900">{a.who}</span>
                <span className="text-xs text-slate-500">{a.role}</span>
                <span className="mt-1 font-mono text-xs text-slate-700">{a.username}</span>
              </button>
            </li>
          ))}
        </ul>
        {USE_MOCKS && <MockReset />}
      </div>
    </div>
  );
}

function MockReset() {
  const [done, setDone] = useState(false);
  return (
    <div className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
      Mock mode: data is stored in this browser only.{" "}
      <button
        type="button"
        className="link"
        onClick={async () => {
          const { resetMockData } = await import("@/lib/mock");
          resetMockData();
          setDone(true);
        }}
      >
        Reset demo data
      </button>
      {done && <span> · Reset.</span>}
    </div>
  );
}
