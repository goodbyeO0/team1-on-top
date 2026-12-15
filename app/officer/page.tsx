"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Empty, ErrorBanner, Loading, PageTitle, PriorityBadge, StatusBadge } from "@/components/ui";
import { api, type ApiError } from "@/lib/api";
import { INCIDENT_LABEL, formatAge } from "@/lib/format";
import { RoleGate, useApiErrorHandler } from "@/lib/session";
import type { Actor, Status, Summary } from "@/lib/types";

type Filter = "open" | "all" | Status;
const FILTERS: { value: Filter; label: string }[] = [
  { value: "open", label: "Open" },
  { value: "submitted", label: "Submitted" },
  { value: "in_review", label: "In review" },
  { value: "info_requested", label: "Info requested" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "all", label: "All" },
];

export default function OfficerQueuePage() {
  return <RoleGate roles={["officer"]}>{(me) => <Queue me={me} />}</RoleGate>;
}

function Queue({ me }: { me: Actor }) {
  const handleErr = useApiErrorHandler();
  const [filter, setFilter] = useState<Filter>("open");
  const [rows, setRows] = useState<Summary[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);

  const load = useCallback(() => {
    const opts = filter === "open" || filter === "all" ? { view: filter } : { status: filter };
    // Order comes from the server (high priority, oldest, ID). Do not re-sort here.
    api.listClaims(opts).then(
      (r) => {
        setRows(r);
        setError(null);
      },
      (e) => setError(handleErr(e)),
    );
  }, [filter, handleErr]);

  useEffect(load, [load]);

  const assignee = (s: Summary) => (!s.officerId ? "Unassigned" : s.officerId === me.id ? "You" : s.officerId);
  const high = rows?.filter((r) => r.priority === "high").length ?? 0;
  const unassigned = rows?.filter((r) => !r.officerId).length ?? 0;

  return (
    <>
      <PageTitle title="Claims queue">
        <button type="button" className="btn-secondary" onClick={load}>
          Refresh
        </button>
      </PageTitle>

      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
          <div role="group" aria-label="Filter claims" className="flex w-max gap-1.5">
            {FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                aria-pressed={filter === f.value}
                onClick={() => {
                  if (f.value === filter) return;
                  setRows(null);
                  setFilter(f.value);
                }}
                className={`min-h-11 rounded-full border px-4 text-sm font-medium ${
                  filter === f.value ? "border-teal-800 bg-teal-800 text-white" : "border-slate-300 bg-white text-slate-700"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
        {rows && (
          <p className="text-sm text-slate-600">
            {rows.length} claim{rows.length === 1 ? "" : "s"} · {high} high priority · {unassigned} unassigned
          </p>
        )}
      </div>

      <ErrorBanner error={error} />
      {!rows && !error && <Loading />}
      {rows && rows.length === 0 && <Empty title="No claims match this filter." />}

      {rows && rows.length > 0 && (
        <>
          {/* Cards on phones */}
          <ul className="space-y-3 md:hidden">
            {rows.map((s) => (
              <li key={s.id}>
                <Link href={`/officer/${encodeURIComponent(s.id)}`} className="block rounded-xl border border-slate-200 bg-white p-4 hover:border-teal-600">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{s.id}</span>
                    <StatusBadge status={s.status} />
                    <PriorityBadge priority={s.priority} />
                  </div>
                  {s.priority === "high" && <p className="mt-1 text-xs text-rose-800">Car can&apos;t be driven</p>}
                  <p className="mt-2 text-sm text-slate-700">
                    {s.vehicle} · {INCIDENT_LABEL[s.incidentType]}
                  </p>
                  <p className="text-xs text-slate-500">
                    {assignee(s)} · waiting {formatAge(s.submittedAt)}
                  </p>
                </Link>
              </li>
            ))}
          </ul>

          {/* Table on tablet/desktop */}
          <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white md:block">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Claims sorted by urgency, most urgent first</caption>
              <thead className="bg-slate-50 text-xs text-slate-600">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">Priority</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Claim</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Vehicle · Type</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Status</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Assignee</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Age</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <PriorityBadge priority={s.priority} />
                      {s.priority === "high" && <span className="block pt-1 text-xs text-rose-800">Car can&apos;t be driven</span>}
                    </td>
                    <td className="px-4 py-3">
                      <Link href={`/officer/${encodeURIComponent(s.id)}`} className="link">
                        {s.id}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      {s.vehicle} · {INCIDENT_LABEL[s.incidentType]}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={s.status} />
                    </td>
                    <td className="px-4 py-3">{assignee(s)}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{formatAge(s.submittedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
