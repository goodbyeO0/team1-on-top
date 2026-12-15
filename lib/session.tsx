"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "./api";
import type { Actor, Role } from "./types";
import { Loading, NoAccess } from "@/components/ui";

interface SessionValue {
  me: Actor | null;
  loading: boolean;
  setMe: (a: Actor | null) => void;
  signOut: () => Promise<void>;
}

const SessionContext = createContext<SessionValue | null>(null);

export const HOME_FOR: Record<Role, string> = { customer: "/", officer: "/officer", garage: "/garage" };

export function SessionProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Actor | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;
    api
      .me()
      .then((a) => !cancelled && setMe(a))
      .catch(() => !cancelled && setMe(null))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  const signOut = useCallback(async () => {
    try {
      await api.logout();
    } finally {
      setMe(null);
      router.replace("/login");
    }
  }, [router]);

  return <SessionContext.Provider value={{ me, loading, setMe, signOut }}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const v = useContext(SessionContext);
  if (!v) throw new Error("useSession must be used inside SessionProvider");
  return v;
}

/**
 * Client-side guard for pages. It only decides what to render; the server still
 * enforces every permission (401/403/404) on each API call.
 */
export function RoleGate({ roles, children }: { roles: Role[]; children: (me: Actor) => ReactNode }) {
  const { me, loading } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !me) router.replace("/login");
  }, [loading, me, router]);

  if (loading || !me) return <Loading />;
  if (!roles.includes(me.role)) return <NoAccess home={HOME_FOR[me.role]} />;
  return <>{children(me)}</>;
}

/** Turn an API error into a redirect (401) or keep it for display. */
export function useApiErrorHandler() {
  const router = useRouter();
  const { setMe } = useSession();
  return useCallback(
    (e: unknown): ApiError => {
      const err = e instanceof ApiError ? e : new ApiError(0, { code: "BAD_INPUT", message: "Something went wrong. Please try again." });
      if (err.status === 401) {
        setMe(null);
        router.replace("/login");
      }
      return err;
    },
    [router, setMe],
  );
}
