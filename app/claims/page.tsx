"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Empty, ErrorBanner, Loading, PageTitle, StatusBadge } from "@/components/ui";
import { api, type ApiError } from "@/lib/api";
import { INCIDENT_LABEL, STATUS_CUSTOMER_TEXT, formatDateTime } from "@/lib/format";
import { RoleGate, useApiErrorHandler } from "@/lib/session";
import type { Summary } from "@/lib/types";

export default function MyClaimsPage() {
  return <RoleGate roles={["customer"]}>{(me) => <MyClaims name={me.label} />}</RoleGate>;
}

function MyClaims({ name }: { name: string }) {
  const handleErr = useApiErrorHandler();
  const [claims, setClaims] = useState<Summary[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);

  const load = useCallback(() => {
    api.listClaims().then(
      (rows) => {
        setClaims([...rows].sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))); // newest first for customers
        setError(null);
      },
      (e) => setError(handleErr(e)),
    );
  }, [handleErr]);

  useEffect(load, [load]);

  const needsReply = claims?.filter((c) => c.status === "info_requested") ?? [];

  return (
    <>
      <PageTitle title={`Hi ${name}`}>
        <button type="button" className="btn-secondary" onClick={load}>
          Refresh
        </button>
        <Link href="/report/new" className="btn-primary">
          Report incident
        </Link>
      </PageTitle>
      <ErrorBanner error={error} />

      {needsReply.length > 0 && (
        <div role="status" className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          {needsReply.map((c) => (
            <p key={c.id}>
              <Link href={`/claims/${encodeURIComponent(c.id)}`} className="font-semibold underline">
                {c.id}
              </Link>{" "}
              has a question from the claims team. Open it to check whether it needs your reply.
            </p>
          ))}
        </div>
      )}

      {!claims && !error && <Loading />}
      {claims && claims.length === 0 && (
        <Empty title="You have no claims yet.">
          <Link href="/report/new" className="btn-primary">
            Report incident
          </Link>
        </Empty>
      )}
      {claims && claims.length > 0 && (
        <ul className="space-y-3">
          {claims.map((c) => (
            <li key={c.id}>
              <Link
                href={`/claims/${encodeURIComponent(c.id)}`}
                className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-4 hover:border-teal-600 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{c.id}</span>
                    <StatusBadge status={c.status} />
                  </p>
                  <p className="text-sm text-slate-600">
                    {c.vehicle} · {INCIDENT_LABEL[c.incidentType]}
                  </p>
                  <p className="mt-1 text-sm text-slate-800">{STATUS_CUSTOMER_TEXT[c.status]}</p>
                </div>
                <p className="shrink-0 text-xs text-slate-500">Submitted {formatDateTime(c.submittedAt)}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
