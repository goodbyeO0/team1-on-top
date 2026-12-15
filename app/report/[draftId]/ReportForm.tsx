"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Card, CardTitle, Detail, ErrorBanner, Loading, NotFound, PageTitle } from "@/components/ui";
import { api, photoUrl, type ApiError } from "@/lib/api";
import { FIELD_LABEL, INCIDENT_LABEL, formatDateTime, isoToKLInput, klInputToIso } from "@/lib/format";
import { RoleGate, useApiErrorHandler } from "@/lib/session";
import type { Actor, Draft, Fields, Policy } from "@/lib/types";

export default function ReportForm({ params }: { params: Promise<{ draftId: string }> }) {
  const { draftId } = use(params);
  return <RoleGate roles={["customer"]}>{(me) => <Report draftId={draftId} me={me} />}</RoleGate>;
}

const HINT_STYLE = {
  possible: "border-emerald-300 bg-emerald-50 text-emerald-900",
  unlisted: "border-rose-300 bg-rose-50 text-rose-900",
  review: "border-amber-300 bg-amber-50 text-amber-900",
} as const;
const HINT_TITLE = { possible: "Looks covered (officer will review)", unlisted: "Not listed on this policy", review: "Needs checking" } as const;

function clean(f: Fields): Fields {
  const out: Fields = {};
  for (const [k, v] of Object.entries(f) as [keyof Fields, string | undefined][]) {
    if (typeof v === "string" && v.trim()) (out as Record<string, string>)[k] = k === "occurredAt" ? v : v.trim();
  }
  return out;
}

function Report({ draftId, me }: { draftId: string; me: Actor }) {
  const router = useRouter();
  const handleErr = useApiErrorHandler();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [form, setForm] = useState<Fields>({});
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<"" | "save" | "photo" | "submit">("");
  const [confirmed, setConfirmed] = useState(false);
  const [photoSkipped, setPhotoSkipped] = useState(false);
  const [savedNote, setSavedNote] = useState("");
  const formRef = useRef<HTMLFormElement>(null);

  const load = useCallback(
    () =>
      Promise.all([api.getDraft(draftId), api.policies()]).then(
        ([d, p]) => {
          setError(null);
          setDraft(d);
          setForm(d.fields);
          setPolicies(p);
        },
        (e) => {
          const err = handleErr(e);
          if (err.status === 404) setNotFound(true);
          else setError(err);
        },
      ),
    [draftId, handleErr],
  );

  useEffect(() => {
    load();
  }, [load]);

  const dirty = useMemo(() => draft && JSON.stringify(clean(form)) !== JSON.stringify(clean(draft.fields)), [form, draft]);

  if (notFound) return <NotFound backHref="/" backLabel="Back to chat" />;
  if (!draft) return error ? <ErrorBanner error={error} onRefresh={load} /> : <Loading />;

  const policy = policies.find((p) => p.id === form.policyId);
  const set = <K extends keyof Fields>(k: K, v: Fields[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setFieldErrors((fe) => ({ ...fe, [k]: "" }));
    setConfirmed(false);
    setSavedNote("");
  };

  function localErrors(f: Fields) {
    const e: Record<string, string> = {};
    const blank = (v?: string) => !v || !v.trim();
    if (blank(f.policyId)) e.policyId = "Choose a car.";
    if (!f.incidentType) e.incidentType = "Choose collision or windscreen.";
    if (blank(f.occurredAt)) e.occurredAt = "Enter when it happened.";
    else if (new Date(f.occurredAt!).getTime() > Date.now()) e.occurredAt = "This can't be in the future.";
    if (blank(f.location)) e.location = "Enter where it happened.";
    if (blank(f.description)) e.description = "Describe what happened.";
    if (!f.driverRelation) e.driverRelation = "Tell us who was driving.";
    if (blank(f.driverName)) e.driverName = "Enter the driver's name.";
    if (f.driverRelation === "other" && !f.permission) e.permission = "Choose yes, no or unknown.";
    if (!f.drivable) e.drivable = "Choose yes, no or unknown.";
    return e;
  }

  function focusFirst(keys: string[]) {
    const order = ["policyId", "incidentType", "occurredAt", "location", "description", "driverRelation", "driverName", "permission", "drivable"];
    const first = order.find((k) => keys.includes(k));
    if (first) formRef.current?.querySelector<HTMLElement>(`[data-field="${first}"]`)?.focus();
  }

  /** PATCH only the changed fields; returns the updated draft. */
  async function save(current: Draft): Promise<Draft | null> {
    const next = clean(form);
    const prev = clean(current.fields);
    const changed: Fields = {};
    // The contract has no "clear field" operation (minLength 1), so only non-empty changes are sent.
    for (const k of Object.keys(next) as (keyof Fields)[]) {
      if (next[k] !== prev[k]) (changed as Record<string, string | undefined>)[k] = next[k];
    }
    if (!Object.keys(changed).length) return current;
    try {
      const d = await api.patchDraft(current.id, current.version, changed);
      setDraft(d);
      setForm(d.fields);
      return d;
    } catch (e) {
      const err = handleErr(e);
      setError(err);
      if (err.fields) setFieldErrors(Object.fromEntries(err.fields.map((f) => [f, "Check this field."])));
      return null;
    }
  }

  async function onSave() {
    setBusy("save");
    setError(null);
    const d = await save(draft!);
    if (d) setSavedNote("Draft saved.");
    setBusy("");
  }

  async function onPhoto(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (!["image/jpeg", "image/png"].includes(file.type)) {
      setFieldErrors((fe) => ({ ...fe, photo: "Use a JPEG or PNG photo." }));
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setFieldErrors((fe) => ({ ...fe, photo: "Photos must be 5 MB or smaller." }));
      return;
    }
    setBusy("photo");
    try {
      const saved = await save(draft!); // keep typed fields safe before upload
      if (!saved) return;
      const d = await api.uploadPhoto(saved.id, saved.version, file);
      setDraft(d);
      setFieldErrors((fe) => ({ ...fe, photo: "" }));
    } catch (e) {
      const err = handleErr(e);
      setFieldErrors((fe) => ({ ...fe, photo: err.message }));
    } finally {
      setBusy("");
    }
  }

  async function onSubmit(ev: FormEvent) {
    ev.preventDefault();
    if (busy) return;
    setError(null);
    const errs = localErrors(form);
    setFieldErrors(errs);
    if (Object.keys(errs).length) {
      focusFirst(Object.keys(errs));
      return;
    }
    if (!confirmed) {
      setFieldErrors({ confirm: "Tick the box to confirm you've checked the report." });
      formRef.current?.querySelector<HTMLElement>("#confirm")?.focus();
      return;
    }
    setBusy("submit");
    try {
      const d = await save(draft!);
      if (!d) return;
      const claim = await api.submitClaim(d.id, d.version);
      router.push(`/claims/${encodeURIComponent(claim.summary.id)}?submitted=1`);
    } catch (e) {
      const err = handleErr(e);
      setError(err);
      if (err.fields) {
        setFieldErrors(Object.fromEntries(err.fields.map((f) => [f, `${FIELD_LABEL[f] ?? f} is missing or invalid.`])));
        focusFirst(err.fields);
      }
    } finally {
      setBusy("");
    }
  }

  const describedBy = (k: string) => (fieldErrors[k] ? `${k}-error` : undefined);
  const inputProps = (k: string) => ({ "data-field": k, "aria-invalid": !!fieldErrors[k], "aria-describedby": describedBy(k) });
  const isWindscreenParked = form.incidentType === "windscreen";

  return (
    <>
      <PageTitle title="Report an incident">
        <Link href="/" className="btn-secondary">
          Back to chat
        </Link>
      </PageTitle>
      <ErrorBanner error={error} onRefresh={load} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <form ref={formRef} onSubmit={onSubmit} noValidate className="space-y-6">
          <Card>
            <p className="rounded-lg bg-slate-100 p-3 text-sm">
              Reporting as <span className="font-semibold">{me.label}</span> (policyholder)
            </p>

            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <Field id="policyId" label="Car / policy" error={fieldErrors.policyId}>
                <select id="policyId" className="input" value={form.policyId ?? ""} onChange={(e) => set("policyId", e.target.value || undefined)} {...inputProps("policyId")}>
                  <option value="">Choose a car…</option>
                  {policies.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.vehicle} (policy {p.id})
                    </option>
                  ))}
                </select>
              </Field>

              <fieldset>
                <legend className="label">Incident type</legend>
                <div className="flex gap-2" role="radiogroup">
                  {(["collision", "windscreen"] as const).map((t) => (
                    <label key={t} className={`flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-lg border px-3 text-sm font-medium ${form.incidentType === t ? "border-teal-700 bg-teal-50 text-teal-900" : "border-slate-300 bg-white"}`}>
                      <input type="radio" name="incidentType" className="sr-only" checked={form.incidentType === t} onChange={() => set("incidentType", t)} {...inputProps(t === "collision" ? "incidentType" : "incidentType-2")} />
                      {INCIDENT_LABEL[t]}
                    </label>
                  ))}
                </div>
                {fieldErrors.incidentType && <p id="incidentType-error" className="mt-1 text-sm text-rose-700">{fieldErrors.incidentType}</p>}
              </fieldset>

              <Field id="occurredAt" label="When did it happen? (Malaysia time)" error={fieldErrors.occurredAt}>
                <input id="occurredAt" type="datetime-local" className="input" max={isoToKLInput(new Date().toISOString())} value={isoToKLInput(form.occurredAt)} onChange={(e) => set("occurredAt", klInputToIso(e.target.value))} {...inputProps("occurredAt")} />
              </Field>

              <Field id="location" label="Where did it happen?" error={fieldErrors.location}>
                <input id="location" className="input" maxLength={160} placeholder="e.g. Demo Bay 3" value={form.location ?? ""} onChange={(e) => set("location", e.target.value)} {...inputProps("location")} />
              </Field>

              <div className="md:col-span-2">
                <Field id="description" label="What happened?" error={fieldErrors.description}>
                  <textarea id="description" rows={4} className="input" maxLength={2000} placeholder="e.g. Another car hit the right door. It still drives." value={form.description ?? ""} onChange={(e) => set("description", e.target.value)} {...inputProps("description")} />
                </Field>
              </div>
            </div>
          </Card>

          <Card>
            <CardTitle>{isWindscreenParked ? "Who last used the car?" : "Who was driving?"}</CardTitle>
            <fieldset>
              <legend className="sr-only">Driver</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {(
                  [
                    ["holder", `Me (${me.label})`],
                    ["other", "Someone else"],
                  ] as const
                ).map(([v, label], i) => (
                  <label key={v} className={`flex min-h-11 cursor-pointer has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-teal-700 items-center gap-2 rounded-lg border px-3 text-sm ${form.driverRelation === v ? "border-teal-700 bg-teal-50" : "border-slate-300 bg-white"}`}>
                    <input
                      type="radio"
                      name="driverRelation"
                      checked={form.driverRelation === v}
                      onChange={() => {
                        set("driverRelation", v);
                        if (v === "holder") {
                          setForm((f) => ({ ...f, driverRelation: "holder", driverName: f.driverName?.trim() ? f.driverName : me.label, permission: undefined }));
                        } else if (form.driverName === me.label) {
                          setForm((f) => ({ ...f, driverRelation: "other", driverName: "" }));
                        }
                      }}
                      {...(i === 0 ? inputProps("driverRelation") : {})}
                    />
                    {label}
                  </label>
                ))}
              </div>
              {fieldErrors.driverRelation && <p id="driverRelation-error" className="mt-1 text-sm text-rose-700">{fieldErrors.driverRelation}</p>}
            </fieldset>

            {form.driverRelation && (
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <Field id="driverName" label={isWindscreenParked ? "Name of the person who last used the car" : "Driver's name"} error={fieldErrors.driverName}>
                  <input id="driverName" className="input" maxLength={160} placeholder={form.driverRelation === "other" ? "e.g. Demo Son" : ""} value={form.driverName ?? ""} onChange={(e) => set("driverName", e.target.value)} {...inputProps("driverName")} />
                </Field>
                {form.driverRelation === "other" && (
                  <YesNo id="permission" label="Did they have your permission?" value={form.permission} onChange={(v) => set("permission", v)} error={fieldErrors.permission} inputProps={inputProps("permission")} />
                )}
              </div>
            )}

            <div className="mt-4">
              <YesNo id="drivable" label="Can the car still be driven?" value={form.drivable} onChange={(v) => set("drivable", v)} error={fieldErrors.drivable} inputProps={inputProps("drivable")} />
            </div>
          </Card>

          <Card>
            <CardTitle>Photos (optional)</CardTitle>
            <p className="mb-3 text-sm text-slate-600">JPEG or PNG, up to 5 MB each, one at a time. Photos are never sent to the AI.</p>
            {draft.photoIds.length > 0 && (
              <ul className="mb-3 flex flex-wrap gap-2">
                {draft.photoIds.map((id, i) => (
                  <li key={id}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={photoUrl(id)} alt={`Uploaded photo ${i + 1}`} className="size-24 rounded-lg border border-slate-200 object-cover" />
                  </li>
                ))}
              </ul>
            )}
            {!photoSkipped ? (
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <label htmlFor="photo" className="label sr-only">
                  Add a photo of the damage
                </label>
                <input id="photo" type="file" accept="image/jpeg,image/png" className="block w-full text-sm file:mr-3 file:min-h-11 file:rounded-lg file:border-0 file:bg-slate-100 file:px-4 file:font-semibold" disabled={busy === "photo"} aria-describedby={fieldErrors.photo ? "photo-error" : undefined} onChange={(e) => { onPhoto(e.target.files?.[0]); e.target.value = ""; }} />
                {draft.photoIds.length === 0 && (
                  <button type="button" className="btn-secondary shrink-0" onClick={() => setPhotoSkipped(true)}>
                    Skip photos
                  </button>
                )}
              </div>
            ) : (
              <p className="text-sm text-slate-600">
                No photos.{" "}
                <button type="button" className="link" onClick={() => setPhotoSkipped(false)}>
                  Add one after all
                </button>
              </p>
            )}
            {busy === "photo" && <p className="mt-2 text-sm text-slate-500">Uploading…</p>}
            {fieldErrors.photo && <p id="photo-error" className="mt-2 text-sm text-rose-700">{fieldErrors.photo}</p>}
          </Card>

          <Card>
            <label htmlFor="confirm" className="flex min-h-11 cursor-pointer has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-teal-700 items-start gap-3 text-sm">
              <input id="confirm" type="checkbox" className="mt-1 size-5 shrink-0" checked={confirmed} onChange={(e) => { setConfirmed(e.target.checked); setFieldErrors((fe) => ({ ...fe, confirm: "" })); }} aria-describedby={fieldErrors.confirm ? "confirm-error" : undefined} />
              <span>I&apos;ve checked the review panel and the details are correct.</span>
            </label>
            {fieldErrors.confirm && <p id="confirm-error" className="mt-1 text-sm text-rose-700">{fieldErrors.confirm}</p>}
            <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" className="btn-secondary" onClick={onSave} disabled={!!busy || !dirty}>
                {busy === "save" ? "Saving…" : "Save draft"}
              </button>
              <button type="submit" className="btn-primary" disabled={!!busy}>
                {busy === "submit" ? "Submitting…" : "Submit report"}
              </button>
            </div>
            <p className="mt-2 text-right text-xs text-slate-500" role="status">
              {savedNote || (dirty ? "You have unsaved changes." : "All changes saved.")}
            </p>
          </Card>
        </form>

        {/* Review panel: below the form on phones, sticky beside it on desktop. */}
        <aside aria-label="Review your report" className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <Card>
            <CardTitle>Review</CardTitle>
            <dl className="grid grid-cols-2 gap-3">
              <Detail label="Reporter">{me.label}</Detail>
              <Detail label={isWindscreenParked ? "Last used by" : "Actual driver"}>
                {form.driverName ? `${form.driverName}${form.driverRelation === "holder" ? " (you)" : ""}` : "—"}
              </Detail>
              <Detail label="Car">{policy?.vehicle ?? "—"}</Detail>
              <Detail label="Type">{form.incidentType ? INCIDENT_LABEL[form.incidentType] : "—"}</Detail>
              <Detail label="When">{form.occurredAt ? formatDateTime(form.occurredAt) : "—"}</Detail>
              <Detail label="Where">{form.location || "—"}</Detail>
              {form.driverRelation === "other" && <Detail label="Permission">{form.permission ?? "—"}</Detail>}
              <Detail label="Drivable">{form.drivable ?? "—"}</Detail>
              <Detail label="Photos">{draft.photoIds.length || "None"}</Detail>
            </dl>
            {form.description && <p className="mt-3 rounded-lg bg-slate-50 p-2 text-sm [overflow-wrap:anywhere]">{form.description}</p>}
          </Card>

          <div className={`rounded-xl border p-4 text-sm ${HINT_STYLE[draft.hint.result]}`}>
            <p className="font-semibold">Coverage hint: {HINT_TITLE[draft.hint.result]}</p>
            <p className="mt-1">{draft.hint.explanation}</p>
            <p className="mt-2 text-xs opacity-80">
              This is a hint, not a decision. A claims officer reviews every report.
              {dirty && " Save to refresh the hint."}
            </p>
          </div>

          {draft.missing.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm">
              <p className="font-semibold">Still needed (last save)</p>
              <ul className="mt-1 list-inside list-disc text-slate-700">
                {draft.missing.map((m) => (
                  <li key={m}>{FIELD_LABEL[m] ?? m}</li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>
    </>
  );
}

function Field({ id, label, error, children }: { id: string; label: string; error?: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="label">
        {label}
      </label>
      {children}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-sm text-rose-700">
          {error}
        </p>
      )}
    </div>
  );
}

function YesNo({
  id,
  label,
  value,
  onChange,
  error,
  inputProps,
}: {
  id: string;
  label: string;
  value?: "yes" | "no" | "unknown";
  onChange: (v: "yes" | "no" | "unknown") => void;
  error?: string;
  inputProps: Record<string, unknown>;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="label">{label}</legend>
      <div className="grid grid-cols-3 gap-2">
        {(["yes", "no", "unknown"] as const).map((v, i) => (
          <label key={v} className={`flex min-h-11 cursor-pointer has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-teal-700 items-center justify-center rounded-lg border px-2 text-sm font-medium capitalize ${value === v ? "border-teal-700 bg-teal-50 text-teal-900" : "border-slate-300 bg-white"}`}>
            <input type="radio" name={id} className="sr-only" checked={value === v} onChange={() => onChange(v)} {...(i === 0 ? inputProps : {})} />
            {v === "unknown" ? "Not sure" : v}
          </label>
        ))}
      </div>
      {error && (
        <p id={`${id}-error`} className="mt-1 text-sm text-rose-700">
          {error}
        </p>
      )}
    </fieldset>
  );
}
