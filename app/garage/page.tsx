"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Card, Detail, Empty, ErrorBanner, Loading, PageTitle, SuccessBanner } from "@/components/ui";
import { api, type ApiError } from "@/lib/api";
import { INCIDENT_LABEL, formatRM, parseRMToSen } from "@/lib/format";
import { RoleGate, useApiErrorHandler } from "@/lib/session";
import type { Job } from "@/lib/types";

export default function GaragePage() {
  return <RoleGate roles={["garage"]}>{() => <Jobs />}</RoleGate>;
}

function Jobs() {
  const handleErr = useApiErrorHandler();
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);

  const load = useCallback(() => {
    api.jobs().then(
      (j) => {
        setJobs(j);
        setError(null);
      },
      (e) => setError(handleErr(e)),
    );
  }, [handleErr]);

  useEffect(load, [load]);

  return (
    <>
      <PageTitle title="Assigned jobs">
        <button type="button" className="btn-secondary" onClick={load}>
          Refresh
        </button>
      </PageTitle>
      <ErrorBanner error={error} onRefresh={load} />
      {!jobs && !error && <Loading />}
      {jobs && jobs.length === 0 && <Empty title="No jobs assigned to you." />}
      {jobs && jobs.length > 0 && (
        <ul className="grid gap-4 md:grid-cols-2">
          {jobs.map((j) => (
            <li key={j.claimId}>
              <JobCard job={j} onSaved={(updated) => setJobs((all) => all?.map((x) => (x.claimId === updated.claimId ? updated : x)) ?? null)} onReload={load} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function JobCard({ job, onSaved, onReload }: { job: Job; onSaved: (j: Job) => void; onReload: () => void }) {
  const handleErr = useApiErrorHandler();
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<{ amount?: string; note?: string }>({});
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const sen = parseRMToSen(amount);
    const errs = {
      amount: sen === null ? "Enter a positive amount, e.g. 450.00" : undefined,
      note: !note.trim() ? "Describe the repair." : undefined,
    };
    setErrors(errs);
    if (errs.amount || errs.note) return;
    setBusy(true);
    setError(null);
    try {
      const updated = await api.writeEstimate(job.claimId, job.version, sen!, note.trim());
      onSaved(updated);
      setSaved(true);
    } catch (err) {
      setError(handleErr(err));
    } finally {
      setBusy(false);
    }
  }

  const id = (k: string) => `${job.claimId}-${k}`;

  return (
    <Card className="h-full">
      <h2 className="text-lg font-bold">Claim {job.claimId}</h2>
      <dl className="mt-2 grid grid-cols-2 gap-3">
        <Detail label="Vehicle">{job.vehicle}</Detail>
        <Detail label="Incident">{INCIDENT_LABEL[job.incidentType]}</Detail>
      </dl>
      <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm [overflow-wrap:anywhere]">
        <span className="block text-xs font-medium text-slate-500">Damage reported</span>
        {job.damageDescription}
      </p>

      {saved && <div className="mt-3"><SuccessBanner>Estimate saved. The officer and customer can see it now.</SuccessBanner></div>}
      <div className="mt-3">
        <ErrorBanner error={error} onRefresh={onReload} />
      </div>

      {job.estimate ? (
        <div className="mt-1 rounded-lg border border-emerald-200 bg-emerald-50 p-3">
          <p className="text-xs text-emerald-800">Your estimate</p>
          <p className="text-xl font-bold text-emerald-950">{formatRM(job.estimate.amountSen)}</p>
          <p className="text-sm [overflow-wrap:anywhere]">{job.estimate.note}</p>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="mt-1 space-y-3">
          <div>
            <label htmlFor={id("amount")} className="label">
              Estimate (RM)
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-500">RM</span>
              <input
                id={id("amount")}
                className="input pl-11"
                inputMode="decimal"
                placeholder="450.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                aria-invalid={!!errors.amount}
                aria-describedby={errors.amount ? id("amount-error") : undefined}
              />
            </div>
            {errors.amount && <p id={id("amount-error")} className="mt-1 text-sm text-rose-700">{errors.amount}</p>}
          </div>
          <div>
            <label htmlFor={id("note")} className="label">
              Repair note
            </label>
            <input
              id={id("note")}
              className="input"
              maxLength={2000}
              placeholder="e.g. Replace damaged door trim"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              aria-invalid={!!errors.note}
              aria-describedby={errors.note ? id("note-error") : undefined}
            />
            {errors.note && <p id={id("note-error")} className="mt-1 text-sm text-rose-700">{errors.note}</p>}
          </div>
          <button type="submit" className="btn-primary w-full" disabled={busy}>
            {busy ? "Saving…" : "Submit estimate"}
          </button>
          <p className="text-xs text-slate-500">One estimate per job. The claims officer makes the decision.</p>
        </form>
      )}
    </Card>
  );
}
