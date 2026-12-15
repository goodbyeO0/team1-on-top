"use client";

import Link from "next/link";
import { use, useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Card, CardTitle, Detail, ErrorBanner, Loading, NotFound, StatusBadge, SuccessBanner, Timeline, TrackerBar } from "@/components/ui";
import { api, photoUrl, type ApiError } from "@/lib/api";
import { INCIDENT_LABEL, STATUS_CUSTOMER_TEXT, decisionEvent, formatDateTime, formatRM, openRequest } from "@/lib/format";
import { RoleGate, useApiErrorHandler } from "@/lib/session";
import type { Claim } from "@/lib/types";

export default function ClaimTracker({
  params,
  searchParams,
}: {
  params: Promise<{ claimId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { claimId } = use(params);
  const justSubmitted = use(searchParams).submitted === "1";
  return <RoleGate roles={["customer"]}>{() => <Tracker claimId={claimId} justSubmitted={justSubmitted} />}</RoleGate>;
}

function Tracker({ claimId, justSubmitted }: { claimId: string; justSubmitted: boolean }) {
  const handleErr = useApiErrorHandler();
  const [claim, setClaim] = useState<Claim | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [answer, setAnswer] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const replyRef = useRef<HTMLTextAreaElement>(null);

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

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  useEffect(() => {
    load();
  }, [load]);

  if (notFound) return <NotFound backHref="/claims" backLabel="Back to my claims" />;
  if (!claim) return error ? <ErrorBanner error={error} onRefresh={load} /> : <Loading />;

  const s = claim.summary;
  const question = openRequest(claim);
  const decision = decisionEvent(claim);

  async function onReply(e: FormEvent) {
    e.preventDefault();
    if (!question || !answer.trim() || sending) return;
    setSending(true);
    setError(null);
    try {
      const updated = await api.reply(s.id, question.id, s.version, answer.trim());
      setClaim(updated);
      setAnswer("");
      setSent(true);
    } catch (err) {
      setError(handleErr(err));
      replyRef.current?.focus();
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <Link href="/claims" className="link text-sm">
        ← My claims
      </Link>
      <div className="mt-2 mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex flex-wrap items-center gap-2 text-2xl font-bold tracking-tight md:text-3xl">
            Claim {s.id} <StatusBadge status={s.status} />
          </h1>
          <p className="text-sm text-slate-600">
            {s.vehicle} · {INCIDENT_LABEL[s.incidentType]} · Submitted {formatDateTime(s.submittedAt)}
          </p>
        </div>
        <button type="button" className="btn-secondary" onClick={refresh} disabled={refreshing}>
          {refreshing ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      {justSubmitted && (
        <SuccessBanner>
          Claim submitted. Your claim number is <strong>{s.id}</strong>. You can find it any time under My claims.
        </SuccessBanner>
      )}
      {sent && <SuccessBanner>Reply sent. The claims team will pick it up.</SuccessBanner>}
      <ErrorBanner error={error} onRefresh={load} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <div className="space-y-6">
          <Card>
            <TrackerBar status={s.status} />
            <p className="mt-4 text-base font-medium">{STATUS_CUSTOMER_TEXT[s.status]}</p>
            {decision && (
              <div className={`mt-3 rounded-lg p-3 text-sm ${s.status === "approved" ? "bg-emerald-50 text-emerald-900" : "bg-rose-50 text-rose-900"}`}>
                <p className="font-semibold">Decision reason</p>
                <p className="[overflow-wrap:anywhere]">{decision.detail}</p>
              </div>
            )}
          </Card>

          {question && s.status === "info_requested" && (
            <Card className="border-amber-300">
              <CardTitle>The claims team asked</CardTitle>
              <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950 [overflow-wrap:anywhere]">{question.question}</p>
              <form onSubmit={onReply} className="mt-3">
                <label htmlFor="answer" className="label">
                  Your reply
                </label>
                <textarea id="answer" ref={replyRef} rows={3} className="input" maxLength={2000} value={answer} onChange={(e) => setAnswer(e.target.value)} />
                <div className="mt-2 flex justify-end">
                  <button type="submit" className="btn-primary w-full sm:w-auto" disabled={sending || !answer.trim()}>
                    {sending ? "Sending…" : "Send reply"}
                  </button>
                </div>
              </form>
            </Card>
          )}

          {claim.requests.some((r) => r.answer) && (
            <Card>
              <CardTitle>Messages</CardTitle>
              <ul className="space-y-3">
                {claim.requests.map((r) => (
                  <li key={r.id} className="space-y-2 text-sm">
                    <p className="rounded-lg bg-slate-100 p-3 [overflow-wrap:anywhere]">
                      <span className="block text-xs font-semibold text-slate-500">Claims team</span>
                      {r.question}
                    </p>
                    {r.answer && (
                      <p className="ml-6 rounded-lg bg-teal-50 p-3 [overflow-wrap:anywhere]">
                        <span className="block text-xs font-semibold text-teal-800">You</span>
                        {r.answer}
                      </p>
                    )}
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

        <div className="space-y-6">
          {claim.estimate && (
            <Card>
              <CardTitle>Garage estimate</CardTitle>
              <p className="text-2xl font-bold">{formatRM(claim.estimate.amountSen)}</p>
              <p className="text-sm text-slate-700 [overflow-wrap:anywhere]">{claim.estimate.note}</p>
            </Card>
          )}
          <Card>
            <CardTitle>Your report</CardTitle>
            <dl className="grid grid-cols-2 gap-3">
              <Detail label="Reporter">{claim.claimant}</Detail>
              <Detail label="Driver">{claim.report.driverName}</Detail>
              <Detail label="When">{claim.report.occurredAt ? formatDateTime(claim.report.occurredAt) : "—"}</Detail>
              <Detail label="Where">{claim.report.location}</Detail>
              <Detail label="Drivable">{claim.report.drivable}</Detail>
              <Detail label="Photos">{claim.photoIds.length || "None"}</Detail>
            </dl>
            {claim.report.description && <p className="mt-3 rounded-lg bg-slate-50 p-2 text-sm [overflow-wrap:anywhere]">{claim.report.description}</p>}
            {claim.photoIds.length > 0 && (
              <ul className="mt-3 flex flex-wrap gap-2">
                {claim.photoIds.map((id, i) => (
                  <li key={id}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={photoUrl(id)} alt={`Photo ${i + 1}`} className="size-20 rounded-lg border border-slate-200 object-cover" />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
