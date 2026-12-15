"use client";

import Link from "next/link";
import { use, useCallback, useEffect, useState, type FormEvent } from "react";
import { Card, CardTitle, Detail, ErrorBanner, Loading, NotFound, Pill, PriorityBadge, StatusBadge, SuccessBanner, Timeline } from "@/components/ui";
import { api, photoUrl, type ApiError } from "@/lib/api";
import { INCIDENT_LABEL, customerReplied, formatAge, formatDateTime, formatRM, isClosed, openRequest } from "@/lib/format";
import { RoleGate, useApiErrorHandler } from "@/lib/session";
import type { Actor, Claim } from "@/lib/types";

export default function OfficerClaim({ params }: { params: Promise<{ claimId: string }> }) {
  const { claimId } = use(params);
  return <RoleGate roles={["officer"]}>{(me) => <Detailed claimId={claimId} me={me} />}</RoleGate>;
}

function Detailed({ claimId, me }: { claimId: string; me: Actor }) {
  const handleErr = useApiErrorHandler();
  const [claim, setClaim] = useState<Claim | null>(null);
  const [garages, setGarages] = useState<Actor[]>([]);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState("");
  const [flash, setFlash] = useState("");

  const load = useCallback(
    () =>
      api.getClaim(claimId).then(
        (c) => {
          setClaim(c);
          setError(null);
        },
        (e) => {
          const err = handleErr(e);
          if (err.status === 404) setNotFound(true);
          else setError(err);
        },
      ),
    [claimId, handleErr],
  );

  useEffect(() => {
    load();
    api.garages().then(setGarages, () => setGarages([]));
  }, [load]);

  if (notFound) return <NotFound backHref="/officer" backLabel="Back to the queue" />;
  if (!claim) return error ? <ErrorBanner error={error} onRefresh={load} /> : <Loading />;

  const s = claim.summary;
  const mine = s.officerId === me.id;
  const closed = isClosed(s.status);
  const replied = customerReplied(claim);
  const waiting = s.status === "info_requested" && !!openRequest(claim);
  const garageLabel = garages.find((g) => g.id === claim.garageId)?.label ?? claim.garageId;

  /** Run a command with the current version; show server errors (409/422) as-is. */
  async function run(name: string, fn: () => Promise<Claim>, message: string) {
    setBusy(name);
    setError(null);
    setFlash("");
    try {
      setClaim(await fn());
      setFlash(message);
      return true;
    } catch (e) {
      setError(handleErr(e));
      return false;
    } finally {
      setBusy("");
    }
  }

  return (
    <>
      <Link href="/officer" className="link text-sm">
        ← Claims queue
      </Link>
      <div className="mt-2 mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="flex flex-wrap items-center gap-2 text-2xl font-bold tracking-tight md:text-3xl">
            Claim {s.id} <StatusBadge status={s.status} />
            {replied && <Pill tone="amber">Customer replied</Pill>}
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-slate-600">
            <PriorityBadge priority={s.priority} withReason />
            <span>
              Assigned: <strong>{!s.officerId ? "Unassigned" : mine ? "You" : s.officerId}</strong>
            </span>
            <span>· waiting {formatAge(s.submittedAt)}</span>
          </div>
        </div>
        <button type="button" className="btn-secondary shrink-0" onClick={load}>
          Refresh
        </button>
      </div>

      {flash && <SuccessBanner>{flash}</SuccessBanner>}
      <ErrorBanner error={error} onRefresh={load} />

      {/* Actions first on phones; right column on desktop. */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
        <div className="order-2 space-y-6 lg:order-1">
          <Card>
            <CardTitle>What happened</CardTitle>
            <dl className="grid grid-cols-2 gap-3 md:grid-cols-3">
              <Detail label="Claimant (policyholder)">{claim.claimant}</Detail>
              <Detail label="Actual driver">
                {claim.report.driverName}
                {claim.report.driverRelation === "holder" ? " (holder)" : claim.report.driverRelation === "other" ? " (other)" : ""}
              </Detail>
              {claim.report.driverRelation === "other" && <Detail label="Permission">{claim.report.permission}</Detail>}
              <Detail label="Vehicle">{s.vehicle}</Detail>
              <Detail label="Type">{INCIDENT_LABEL[s.incidentType]}</Detail>
              <Detail label="When">{claim.report.occurredAt ? formatDateTime(claim.report.occurredAt) : "—"}</Detail>
              <Detail label="Where">{claim.report.location}</Detail>
              <Detail label="Drivable">{claim.report.drivable}</Detail>
              <Detail label="Submitted">{formatDateTime(s.submittedAt)}</Detail>
            </dl>
            {claim.report.description && <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm [overflow-wrap:anywhere]">{claim.report.description}</p>}
            {claim.photoIds.length > 0 && (
              <ul className="mt-3 flex flex-wrap gap-2">
                {claim.photoIds.map((id, i) => (
                  <li key={id}>
                    <a href={photoUrl(id)} target="_blank" rel="noreferrer">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={photoUrl(id)} alt={`Damage photo ${i + 1}`} className="size-28 rounded-lg border border-slate-200 object-cover" />
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {claim.requests.length > 0 && (
            <Card>
              <CardTitle>Questions and answers</CardTitle>
              <ul className="space-y-3 text-sm">
                {claim.requests.map((r) => (
                  <li key={r.id} className="space-y-2">
                    <p className="rounded-lg bg-slate-100 p-3 [overflow-wrap:anywhere]">
                      <span className="block text-xs font-semibold text-slate-500">Question</span>
                      {r.question}
                    </p>
                    <p className={`ml-6 rounded-lg p-3 [overflow-wrap:anywhere] ${r.answer ? "bg-amber-50" : "bg-white text-slate-500 italic ring-1 ring-slate-200"}`}>
                      <span className="block text-xs font-semibold not-italic text-slate-500">Customer</span>
                      {r.answer ?? "No reply yet"}
                    </p>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Card>
            <CardTitle>History</CardTitle>
            <Timeline events={claim.history} />
          </Card>
        </div>

        <div className="order-1 space-y-6 lg:order-2">
          <Card>
            <CardTitle>Actions</CardTitle>
            {closed ? (
              <p className="text-sm text-slate-700">This claim is closed. No further changes are allowed.</p>
            ) : s.status === "submitted" && !s.officerId ? (
              <button type="button" className="btn-primary w-full" disabled={!!busy} onClick={() => run("take", () => api.take(s.id, s.version), "You took this claim. It is now in review.")}>
                {busy === "take" ? "Taking…" : "Take claim"}
              </button>
            ) : !mine ? (
              <p className="text-sm text-slate-700">This claim is assigned to another officer ({s.officerId}). You can read it but not change it.</p>
            ) : s.status === "in_review" ? (
              <TextAction
                id="question"
                label="Ask the customer for more information"
                placeholder="e.g. Please confirm the point of impact: left or right door?"
                buttons={[{ key: "request", label: "Request info", className: "btn-primary" }]}
                busy={busy}
                onRun={(_, text) => run("request", () => api.requestInfo(s.id, s.version, text), "Question sent to the customer.")}
              />
            ) : waiting ? (
              <p className="text-sm text-slate-700">Waiting for the customer to reply.</p>
            ) : replied ? (
              <TextAction
                id="reason"
                label="Decision reason (shown to the customer)"
                placeholder="e.g. Covered under collision: permitted driver confirmed."
                buttons={[
                  { key: "approved", label: "Approve", className: "btn-success" },
                  { key: "rejected", label: "Reject", className: "btn-danger" },
                ]}
                busy={busy}
                onRun={(key, text) =>
                  run(key, () => api.decide(s.id, s.version, key as "approved" | "rejected", text), key === "approved" ? "Claim approved." : "Claim rejected.")
                }
              />
            ) : (
              <p className="text-sm text-slate-700">No action available right now.</p>
            )}
          </Card>

          <Card>
            <CardTitle>Repair garage</CardTitle>
            {claim.garageId ? (
              <p className="text-sm">
                Assigned to <strong>{garageLabel}</strong>
              </p>
            ) : mine && !closed ? (
              <AssignGarage garages={garages} busy={busy} onAssign={(g) => run("garage", () => api.assignGarage(s.id, s.version, g), "Garage assigned.")} />
            ) : (
              <p className="text-sm text-slate-600">No garage assigned.{!mine && !closed && " Take the claim to assign one."}</p>
            )}
            {claim.estimate ? (
              <div className="mt-3 rounded-lg bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Estimate</p>
                <p className="text-xl font-bold">{formatRM(claim.estimate.amountSen)}</p>
                <p className="text-sm [overflow-wrap:anywhere]">{claim.estimate.note}</p>
              </div>
            ) : (
              claim.garageId && <p className="mt-2 text-sm text-slate-500">No estimate yet.</p>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}

function TextAction({
  id,
  label,
  placeholder,
  buttons,
  busy,
  onRun,
}: {
  id: string;
  label: string;
  placeholder: string;
  buttons: { key: string; label: string; className: string }[];
  busy: string;
  onRun: (key: string, text: string) => Promise<boolean>;
}) {
  const [text, setText] = useState("");
  const blank = !text.trim();
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const key = ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value ?? buttons[0].key;
    if (blank) return;
    if (await onRun(key, text.trim())) setText("");
  }
  return (
    <form onSubmit={submit}>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <textarea id={id} rows={3} className="input" maxLength={2000} placeholder={placeholder} value={text} onChange={(e) => setText(e.target.value)} />
      {blank && <p className="mt-1 text-xs text-slate-500">Required before you can continue.</p>}
      <div className={`mt-3 grid gap-2 ${buttons.length > 1 ? "grid-cols-2" : ""}`}>
        {buttons.map((b) => (
          <button key={b.key} type="submit" value={b.key} className={b.className} disabled={blank || !!busy}>
            {busy === b.key ? "Saving…" : b.label}
          </button>
        ))}
      </div>
    </form>
  );
}

function AssignGarage({ garages, busy, onAssign }: { garages: Actor[]; busy: string; onAssign: (id: string) => Promise<boolean> }) {
  const [garageId, setGarageId] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (garageId) onAssign(garageId);
      }}
      className="flex flex-col gap-2 sm:flex-row lg:flex-col"
    >
      <label htmlFor="garage" className="sr-only">
        Garage
      </label>
      <select id="garage" className="input" value={garageId} onChange={(e) => setGarageId(e.target.value)}>
        <option value="">Choose a garage…</option>
        {garages.map((g) => (
          <option key={g.id} value={g.id}>
            {g.label}
          </option>
        ))}
      </select>
      <button type="submit" className="btn-secondary shrink-0" disabled={!garageId || !!busy}>
        {busy === "garage" ? "Assigning…" : "Assign garage"}
      </button>
    </form>
  );
}
