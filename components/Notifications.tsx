"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { changedClaims, isOwnEvent, messageFor, toSeen, type Seen } from "@/lib/notify";
import { useSession } from "@/lib/session";

const POLL_MS = 15_000;
const TOAST_MS = 8_000;

interface Toast {
  id: number;
  text: string;
  href: string;
}

/**
 * Simple status-change notifications: polls GET /api/claims, compares each claim's
 * version with the last poll, and shows a toast for changes made by someone else.
 * Customers and officers only. The first poll after sign-in is silent.
 */
export function Notifications() {
  const { me } = useSession();
  const [toasts, setToasts] = useState<Toast[]>([]);
  const seen = useRef<Seen | null>(null);
  const nextId = useRef(1);

  useEffect(() => {
    seen.current = null;
    if (!me || me.role === "garage") return;
    let stopped = false;
    const base = me.role === "officer" ? "/officer" : "/claims";

    async function poll() {
      if (!me || document.visibilityState === "hidden") return;
      try {
        const rows = await api.listClaims(me.role === "officer" ? { view: "all" } : {});
        const prev = seen.current;
        seen.current = toSeen(rows);
        if (!prev || stopped) return; // first poll: just remember versions

        for (const s of changedClaims(prev, rows)) {
          // Officers: only new claims, or changes on claims assigned to them.
          if (me.role === "officer" && prev[s.id] !== undefined && s.officerId !== me.id) continue;
          const claim = await api.getClaim(s.id);
          const latest = claim.history[claim.history.length - 1];
          if (!latest || isOwnEvent(latest, me) || stopped) continue;
          const id = nextId.current++;
          setToasts((t) => [...t.slice(-2), { id, text: messageFor(s.id, latest, me), href: `${base}/${encodeURIComponent(s.id)}` }]);
          setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), TOAST_MS);
        }
      } catch {
        /* notifications are best-effort; pages show their own errors */
      }
    }

    poll();
    const timer = setInterval(poll, POLL_MS);
    document.addEventListener("visibilitychange", poll);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [me]);

  if (!toasts.length) return null;
  return (
    <div
      aria-live="polite"
      className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 flex flex-col gap-2 sm:inset-x-auto sm:right-4 sm:w-96"
    >
      {toasts.map((t) => (
        <div key={t.id} role="status" className="flex items-center gap-3 rounded-xl border border-teal-200 bg-white p-3 text-sm shadow-lg">
          <span aria-hidden className="size-2.5 shrink-0 rounded-full bg-teal-600" />
          <p className="min-w-0 flex-1 [overflow-wrap:anywhere]">{t.text}</p>
          <Link href={t.href} className="link shrink-0" onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))}>
            Open
          </Link>
          <button
            type="button"
            aria-label="Dismiss notification"
            className="grid size-8 shrink-0 place-items-center rounded-md text-slate-500 hover:bg-slate-100"
            onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))}
          >
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}
