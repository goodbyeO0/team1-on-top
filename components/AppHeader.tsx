"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { HOME_FOR, useSession } from "@/lib/session";
import type { Role } from "@/lib/types";

const NAV: Record<Role, { href: string; label: string }[]> = {
  customer: [
    { href: "/", label: "Chat" },
    { href: "/report/new", label: "Report incident" },
    { href: "/policies", label: "Policies" },
    { href: "/claims", label: "My claims" },
  ],
  officer: [{ href: "/officer", label: "Claims queue" }],
  garage: [{ href: "/garage", label: "Jobs" }],
};

const ROLE_LABEL: Record<Role, string> = { customer: "Customer", officer: "Claims officer", garage: "Garage" };

export function AppHeader() {
  const { me, signOut } = useSession();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const links = me ? NAV[me.role] : [];
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/80">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2 md:px-6">
        <Link href={me ? HOME_FOR[me.role] : "/login"} className="flex min-h-11 items-center gap-2 font-bold text-slate-900">
          <span aria-hidden className="grid size-7 place-items-center rounded-md bg-teal-800 text-xs text-white">
            CE
          </span>
          Claims Express
        </Link>

        {me && (
          <>
            <nav aria-label="Main" className="ml-4 hidden items-center gap-1 md:flex">
              {links.map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  aria-current={isActive(l.href) ? "page" : undefined}
                  className={`rounded-md px-3 py-2 text-sm font-medium ${
                    isActive(l.href) ? "bg-teal-50 text-teal-900" : "text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {l.label}
                </Link>
              ))}
            </nav>

            <div className="ml-auto hidden items-center gap-3 md:flex">
              <span className="text-right text-sm leading-tight">
                <span className="block font-medium text-slate-900">{me.label}</span>
                <span className="block text-xs text-slate-500">{ROLE_LABEL[me.role]}</span>
              </span>
              <button type="button" onClick={signOut} className="btn-secondary">
                Sign out
              </button>
            </div>

            <button
              type="button"
              className="btn-secondary ml-auto md:hidden"
              aria-expanded={open}
              aria-controls="mobile-nav"
              onClick={() => setOpen((v) => !v)}
            >
              Menu
            </button>
          </>
        )}
      </div>

      {me && open && (
        <div id="mobile-nav" className="border-t border-slate-200 px-4 pb-3 md:hidden">
          <p className="py-2 text-sm text-slate-600">
            Signed in as <span className="font-medium text-slate-900">{me.label}</span> ({ROLE_LABEL[me.role]})
          </p>
          <nav aria-label="Main mobile" className="flex flex-col">
            {links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                onClick={() => setOpen(false)}
                aria-current={isActive(l.href) ? "page" : undefined}
                className={`flex min-h-11 items-center rounded-md px-3 text-base ${
                  isActive(l.href) ? "bg-teal-50 font-semibold text-teal-900" : "text-slate-800"
                }`}
              >
                {l.label}
              </Link>
            ))}
          </nav>
          <button type="button" onClick={signOut} className="btn-secondary mt-2 w-full">
            Sign out
          </button>
        </div>
      )}
    </header>
  );
}
