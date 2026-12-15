"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import type { ApiError } from "@/lib/api";
import { STATUS_LABEL, formatDateTime } from "@/lib/format";
import type { ClaimEvent, Priority, Status } from "@/lib/types";

// ---------- badges ----------

const STATUS_STYLE: Record<Status, string> = {
  submitted: "bg-slate-100 text-slate-800 ring-slate-300",
  in_review: "bg-sky-50 text-sky-900 ring-sky-300",
  info_requested: "bg-amber-50 text-amber-900 ring-amber-300",
  approved: "bg-emerald-50 text-emerald-900 ring-emerald-300",
  rejected: "bg-rose-50 text-rose-900 ring-rose-300",
};

export function StatusBadge({ status }: { status: Status }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${STATUS_STYLE[status]}`}>
      {STATUS_LABEL[status]}
    </span>
  );
}

export function PriorityBadge({ priority, withReason = false }: { priority: Priority; withReason?: boolean }) {
  const high = priority === "high";
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${
        high ? "bg-rose-600 text-white ring-rose-700" : "bg-white text-slate-700 ring-slate-300"
      }`}
    >
      {high ? "High" : "Normal"}
      {withReason && <span className="font-normal">· {high ? "Car can't be driven" : "Car drivable or unknown"}</span>}
    </span>
  );
}

export function Pill({ children, tone = "slate" }: { children: ReactNode; tone?: "slate" | "amber" | "teal" }) {
  const t = { slate: "bg-slate-100 text-slate-700", amber: "bg-amber-100 text-amber-900", teal: "bg-teal-100 text-teal-900" }[tone];
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${t}`}>{children}</span>;
}

// ---------- layout bits ----------

export function PageTitle({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900 md:text-3xl">{title}</h1>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-xl border border-slate-200 bg-white p-4 md:p-5 ${className}`}>{children}</section>;
}

export function CardTitle({ children }: { children: ReactNode }) {
  return <h2 className="mb-3 text-base font-semibold text-slate-900">{children}</h2>;
}

export function Loading({ label = "Loading…" }: { label?: string }) {
  return (
    <div role="status" className="flex min-h-[30svh] items-center justify-center text-slate-500">
      <span className="mr-2 inline-block size-4 animate-spin rounded-full border-2 border-slate-300 border-t-teal-700 motion-reduce:animate-none" />
      {label}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
      <p className="font-medium text-slate-800">{title}</p>
      {children && <div className="mt-3">{children}</div>}
    </div>
  );
}

export function NoAccess({ home }: { home: string }) {
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <h1 className="text-xl font-bold text-slate-900">You don&apos;t have access to this page</h1>
      <p className="mt-2 text-slate-600">This page belongs to a different role.</p>
      <Link href={home} className="btn-primary mt-6 inline-flex">
        Go to my home page
      </Link>
    </div>
  );
}

export function NotFound({ backHref, backLabel }: { backHref: string; backLabel: string }) {
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <h1 className="text-xl font-bold text-slate-900">Not found</h1>
      <p className="mt-2 text-slate-600">We couldn&apos;t find that item.</p>
      <Link href={backHref} className="btn-secondary mt-6 inline-flex">
        {backLabel}
      </Link>
    </div>
  );
}

/** Error banner. Shows a Refresh action for stale-version conflicts. */
export function ErrorBanner({ error, onRefresh }: { error: ApiError | null; onRefresh?: () => void }) {
  if (!error) return null;
  const stale = error.code === "STALE_VERSION";
  return (
    <div role="alert" className="mb-4 flex flex-col gap-3 rounded-lg border border-rose-300 bg-rose-50 p-3 text-sm text-rose-900 sm:flex-row sm:items-center sm:justify-between">
      <span>{error.message}</span>
      {stale && onRefresh && (
        <button type="button" onClick={onRefresh} className="btn-secondary shrink-0">
          Refresh
        </button>
      )}
    </div>
  );
}

export function SuccessBanner({ children }: { children: ReactNode }) {
  return (
    <div role="status" className="mb-4 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900">
      {children}
    </div>
  );
}

// ---------- claim timeline ----------

const STEPS = ["Submitted", "In review", "Info requested", "Decision"] as const;
const STEP_INDEX: Record<Status, number> = { submitted: 0, in_review: 1, info_requested: 2, approved: 3, rejected: 3 };

/** Parcel-tracker style progress bar. */
export function TrackerBar({ status }: { status: Status }) {
  const current = STEP_INDEX[status];
  return (
    <ol className="grid grid-cols-4 gap-1.5" aria-label="Claim progress">
      {STEPS.map((label, i) => {
        const doneStep = i < current || (i === current && i === 3);
        const active = i === current;
        const text = i === 3 && current === 3 ? STATUS_LABEL[status] : label;
        return (
          <li key={label} aria-current={active ? "step" : undefined} className="flex min-w-0 flex-col gap-1.5">
            <span
              className={`h-1.5 rounded-full ${
                status === "rejected" && i === 3 ? "bg-rose-500" : doneStep || active ? "bg-teal-700" : "bg-slate-200"
              }`}
            />
            <span className={`truncate text-xs ${active ? "font-semibold text-slate-900" : "text-slate-500"}`}>{text}</span>
          </li>
        );
      })}
    </ol>
  );
}

/** Chronological history (ordered by seq). */
export function Timeline({ events }: { events: ClaimEvent[] }) {
  const sorted = [...events].sort((a, b) => a.seq - b.seq);
  if (!sorted.length) return <p className="text-sm text-slate-500">No history yet.</p>;
  return (
    <ol className="relative ml-2 border-l border-slate-200">
      {sorted.map((e) => (
        <li key={e.seq} className="mb-4 ml-4 last:mb-0">
          <span className="absolute -left-1.5 mt-1.5 size-3 rounded-full border-2 border-white bg-teal-700" />
          <p className="text-sm text-slate-900 [overflow-wrap:anywhere]">{e.detail}</p>
          <p className="text-xs text-slate-500">
            {e.actorLabel} · <time dateTime={e.at}>{formatDateTime(e.at)}</time>
            {e.toStatus && (
              <>
                {" "}
                · now <span className="font-medium">{STATUS_LABEL[e.toStatus]}</span>
              </>
            )}
          </p>
        </li>
      ))}
    </ol>
  );
}

/** Label/value row used in detail views. */
export function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="text-sm text-slate-900 [overflow-wrap:anywhere]">{children ?? "—"}</dd>
    </div>
  );
}

export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="mt-1 text-sm text-rose-700">
      {message}
    </p>
  );
}
