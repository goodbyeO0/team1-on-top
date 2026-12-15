"use client";

import { useEffect, useState } from "react";
import { Card, Empty, ErrorBanner, Loading, PageTitle } from "@/components/ui";
import { api, type ApiError } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { RoleGate, useApiErrorHandler } from "@/lib/session";
import type { Policy } from "@/lib/types";

export default function PoliciesPage() {
  return <RoleGate roles={["customer"]}>{() => <Policies />}</RoleGate>;
}

function Policies() {
  const handleErr = useApiErrorHandler();
  const [policies, setPolicies] = useState<Policy[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);

  useEffect(() => {
    api.policies().then(setPolicies, (e) => setError(handleErr(e)));
  }, [handleErr]);

  return (
    <>
      <PageTitle title="My policies" />
      <ErrorBanner error={error} />
      {!policies && !error && <Loading />}
      {policies && policies.length === 0 && <Empty title="You have no policies yet." />}
      {policies && policies.length > 0 && (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {policies.map((p) => (
            <li key={p.id}>
              <Card className="h-full">
                <p className="text-xs text-slate-500">Policy {p.id}</p>
                <h2 className="text-lg font-bold">{p.vehicle}</h2>
                <p className="mt-1 text-sm text-slate-600">
                  {formatDate(p.validFrom)} – {formatDate(p.validThrough)}
                </p>
                <ul className="mt-3 space-y-1.5 text-sm">
                  <Benefit on={p.collision} label="Collision" />
                  <Benefit on={p.glass} label="Windscreen" />
                </ul>
                <p className="mt-3 text-sm text-slate-700">
                  <span className="font-medium">Who can drive:</span>{" "}
                  {p.driverRule === "permitted" ? "You, or another driver with your permission" : "You (policyholder) only"}
                </p>
              </Card>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-6 text-xs text-slate-500">These terms are fictional and exist only for this demo.</p>
    </>
  );
}

function Benefit({ on, label }: { on: boolean; label: string }) {
  return (
    <li className="flex items-center gap-2">
      <span aria-hidden className={`grid size-5 place-items-center rounded-full text-xs ${on ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-500"}`}>
        {on ? "✓" : "✕"}
      </span>
      {label}: <span className="font-medium">{on ? "Covered" : "Not listed"}</span>
    </li>
  );
}
