// Server-only: claims, guarded workflow transitions, history, garage jobs.
// Every mutation runs in one immediate transaction: scope → guards → version → update → event.
import type { Actor, Claim, ClaimEvent, Fields, InfoRequest, Job, Status, Summary } from "@/lib/types";
import { now } from "./auth";
import { db } from "./db";
import { loadDraftRow, newId, ownDraftRow, photoIdsFor, rowFields } from "./drafts";
import { apiError, errors, HttpError } from "./http";
import { missingFields, priorityFor } from "./rules";

interface ClaimRow {
  id: string;
  draft_id: string;
  status: Status;
  version: number;
  officer_id: string | null;
  garage_id: string | null;
  priority: "high" | "normal";
  submitted_at: string;
}

const ORDER = "ORDER BY CASE c.priority WHEN 'high' THEN 0 ELSE 1 END, c.submitted_at, c.id";
const TERMINAL: Status[] = ["approved", "rejected"];

const fail = (status: number, code: Parameters<typeof apiError>[1], message: string, fields?: string[]) =>
  new HttpError(apiError(status, code, message, fields));
const stale = () => fail(409, "STALE_VERSION", "This claim changed. Refresh to see the latest update.");

// ---------- reads ----------

function claimRow(claimId: string): ClaimRow | undefined {
  return db().prepare("SELECT * FROM claims WHERE id = ?").get(claimId) as ClaimRow | undefined;
}

function vehicleOf(policyId?: string): string {
  if (!policyId) return "Unknown car";
  const p = db().prepare("SELECT vehicle FROM policies WHERE id = ?").get(policyId) as { vehicle: string } | undefined;
  return p?.vehicle ?? "Unknown car";
}

function summaryOf(c: ClaimRow, fields: Fields): Summary {
  return {
    id: c.id,
    status: c.status,
    version: c.version,
    submittedAt: c.submitted_at,
    priority: c.priority,
    vehicle: vehicleOf(fields.policyId),
    incidentType: fields.incidentType!,
    ...(c.officer_id ? { officerId: c.officer_id } : {}),
  };
}

function estimateOf(claimId: string) {
  return db().prepare("SELECT amount_sen AS amountSen, note FROM estimates WHERE claim_id = ?").get(claimId) as
    | { amountSen: number; note: string }
    | undefined;
}

function requestsOf(claimId: string): InfoRequest[] {
  const rows = db().prepare("SELECT id, question, answer FROM requests WHERE claim_id = ? ORDER BY rowid").all(claimId) as {
    id: string;
    question: string;
    answer: string | null;
  }[];
  return rows.map((r) => (r.answer ? { id: r.id, question: r.question, answer: r.answer } : { id: r.id, question: r.question }));
}

function claimView(c: ClaimRow, viewer: Actor): Claim {
  const draft = loadDraftRow(c.draft_id)!;
  const fields = rowFields(draft);
  const conn = db();
  const owner = conn.prepare("SELECT label FROM actors WHERE id = ?").get(draft.owner_id) as { label: string };
  const events = conn
    .prepare(
      `SELECT e.seq, e.kind, e.at, e.detail, e.from_status, e.to_status, a.id AS actor_id, a.role, a.label
       FROM events e JOIN actors a ON a.id = e.actor_id WHERE e.claim_id = ? ORDER BY e.seq`,
    )
    .all(c.id) as {
    seq: number;
    kind: string;
    at: string;
    detail: string;
    from_status: Status | null;
    to_status: Status | null;
    actor_id: string;
    role: string;
    label: string;
  }[];
  // Customers see "You" and "Claims team" rather than staff names.
  const label = (e: (typeof events)[number]) =>
    viewer.role !== "customer" ? e.label : e.actor_id === viewer.id ? "You" : e.role === "officer" ? "Claims team" : e.label;
  const history: ClaimEvent[] = events.map((e) => ({
    seq: e.seq,
    kind: e.kind,
    actorLabel: label(e),
    at: e.at,
    detail: e.detail,
    ...(e.from_status ? { fromStatus: e.from_status } : {}),
    ...(e.to_status ? { toStatus: e.to_status } : {}),
  }));
  const estimate = estimateOf(c.id);
  return {
    summary: summaryOf(c, fields),
    report: fields,
    claimant: owner.label,
    history,
    requests: requestsOf(c.id),
    photoIds: photoIdsFor(c.draft_id),
    ...(c.garage_id ? { garageId: c.garage_id } : {}),
    ...(estimate ? { estimate } : {}),
  };
}

/** Customer: own claims (all by default). Officer: open queue by default, or `view=all`. */
export function listClaims(actor: Actor, opts: { view?: "open" | "all"; status?: Status }): Summary[] {
  const where: string[] = [];
  const args: unknown[] = [];
  if (actor.role === "customer") {
    where.push("d.owner_id = ?");
    args.push(actor.id);
  }
  if (opts.status) {
    where.push("c.status = ?");
    args.push(opts.status);
  } else if (actor.role === "officer" && opts.view !== "all") {
    where.push("c.status NOT IN ('approved','rejected')");
  }
  const rows = db()
    .prepare(`SELECT c.* FROM claims c JOIN drafts d ON d.id = c.draft_id ${where.length ? "WHERE " + where.join(" AND ") : ""} ${ORDER}`)
    .all(...args) as ClaimRow[];
  return rows.map((c) => summaryOf(c, rowFields(loadDraftRow(c.draft_id)!)));
}

/** Customer: own claim only. Officer: any submitted claim (peers may inspect). Others: 404. */
function visibleClaim(actor: Actor, claimId: string): ClaimRow {
  const c = claimRow(claimId);
  if (!c) throw new HttpError(errors.notFound());
  if (actor.role === "customer" && loadDraftRow(c.draft_id)?.owner_id !== actor.id) throw new HttpError(errors.notFound());
  return c;
}

export function getClaim(actor: Actor, claimId: string): Claim {
  return claimView(visibleClaim(actor, claimId), actor);
}

// ---------- writes ----------

function addEvent(claimId: string, actorId: string, kind: string, detail: string, from?: Status, to?: Status) {
  db()
    .prepare("INSERT INTO events (claim_id, kind, actor_id, at, from_status, to_status, detail) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .run(claimId, kind, actorId, now().toISOString(), from ?? null, to ?? null, detail);
}

function bump(c: ClaimRow, changes: Partial<Pick<ClaimRow, "status" | "officer_id" | "garage_id">> = {}) {
  const keys = Object.keys(changes) as (keyof typeof changes)[];
  const sets = [...keys.map((k) => `${k} = ?`), "version = version + 1"].join(", ");
  const res = db()
    .prepare(`UPDATE claims SET ${sets} WHERE id = ? AND version = ?`)
    .run(...keys.map((k) => changes[k]), c.id, c.version);
  if (res.changes !== 1) throw stale();
}

const tx = <T>(fn: () => T): T => db().transaction(fn).immediate();

/** Explicit report-page submission. A replay for the same draft returns the original claim (200). */
export function submitClaim(actor: Actor, draftId: string, version: number): { claim: Claim; created: boolean } {
  return tx(() => {
    const draft = ownDraftRow(actor.id, draftId);
    const existing = db().prepare("SELECT * FROM claims WHERE draft_id = ?").get(draftId) as ClaimRow | undefined;
    if (existing) return { claim: claimView(existing, actor), created: false };
    if (draft.version !== version)
      throw fail(409, "STALE_VERSION", "This report changed. Refresh to see the latest version.");

    const fields = rowFields(draft);
    const missing = missingFields(fields);
    if (fields.occurredAt && new Date(fields.occurredAt).getTime() > now().getTime() && !missing.includes("occurredAt"))
      missing.push("occurredAt");
    if (fields.policyId && !db().prepare("SELECT 1 FROM policies WHERE id = ? AND owner_id = ?").get(fields.policyId, actor.id))
      missing.push("policyId");
    if (missing.length) throw fail(422, "INCOMPLETE_REPORT", "Some details are missing or invalid.", missing);

    const id = newId("CL");
    db()
      .prepare("INSERT INTO claims (id, draft_id, status, version, priority, submitted_at) VALUES (?, ?, 'submitted', 1, ?, ?)")
      .run(id, draftId, priorityFor(fields), now().toISOString());
    addEvent(id, actor.id, "submitted", "Report submitted", undefined, "submitted");
    return { claim: claimView(claimRow(id)!, actor), created: true };
  });
}

/** Shared officer-command guards: exists → assigned to someone else (403) → version. */
function officerClaim(actor: Actor, claimId: string, version: number, { allowOtherAssignee = false } = {}): ClaimRow {
  const c = claimRow(claimId);
  if (!c) throw new HttpError(errors.notFound());
  if (!allowOtherAssignee && c.officer_id && c.officer_id !== actor.id)
    throw fail(403, "ROLE_FORBIDDEN", "Only the assigned officer can do this.");
  if (c.version !== version) throw stale();
  return c;
}

const notMine = () => fail(403, "ROLE_FORBIDDEN", "Only the assigned officer can do this.");

export function takeClaim(actor: Actor, claimId: string, version: number): Claim {
  return tx(() => {
    const c = officerClaim(actor, claimId, version, { allowOtherAssignee: true });
    if (c.status !== "submitted" || c.officer_id) throw fail(409, "INVALID_TRANSITION", "This claim has already been taken.");
    bump(c, { status: "in_review", officer_id: actor.id });
    addEvent(c.id, actor.id, "taken", "Claim taken for review", "submitted", "in_review");
    return claimView(claimRow(c.id)!, actor);
  });
}

export function requestInfo(actor: Actor, claimId: string, version: number, question: string): Claim {
  return tx(() => {
    const c = officerClaim(actor, claimId, version);
    if (c.status !== "in_review")
      throw fail(409, "INVALID_TRANSITION", "You can only ask a question while the claim is in review.");
    if (c.officer_id !== actor.id) throw notMine();
    const q = question.trim();
    if (!q) throw fail(422, "INCOMPLETE_REPORT", "Write a question first.", ["question"]);
    db().prepare("INSERT INTO requests (id, claim_id, question) VALUES (?, ?, ?)").run(newId("R"), c.id, q);
    bump(c, { status: "info_requested" });
    addEvent(c.id, actor.id, "info_requested", `More information requested: ${q}`, "in_review", "info_requested");
    return claimView(claimRow(c.id)!, actor);
  });
}

export function replyToRequest(actor: Actor, claimId: string, requestId: string, version: number, answer: string): Claim {
  return tx(() => {
    const c = visibleClaim(actor, claimId);
    const r = db().prepare("SELECT id, answer FROM requests WHERE id = ? AND claim_id = ?").get(requestId, c.id) as
      | { id: string; answer: string | null }
      | undefined;
    if (!r) throw new HttpError(errors.notFound());
    if (c.version !== version) throw stale();
    if (c.status !== "info_requested" || r.answer)
      throw fail(409, "INVALID_TRANSITION", "This question has already been answered.");
    const a = answer.trim();
    if (!a) throw fail(422, "INCOMPLETE_REPORT", "Write a reply first.", ["answer"]);
    db().prepare("UPDATE requests SET answer = ? WHERE id = ?").run(a, r.id);
    bump(c);
    addEvent(c.id, actor.id, "replied", `Customer replied: ${a}`);
    return claimView(claimRow(c.id)!, actor);
  });
}

export function decide(actor: Actor, claimId: string, version: number, outcome: "approved" | "rejected", reason: string): Claim {
  return tx(() => {
    const c = officerClaim(actor, claimId, version);
    const reqs = requestsOf(c.id);
    if (c.status !== "info_requested" || !reqs.length || reqs.some((r) => !r.answer))
      throw fail(409, "INVALID_TRANSITION", "A decision needs an answered information request first.");
    if (c.officer_id !== actor.id) throw notMine();
    const why = reason.trim();
    if (!why) throw fail(422, "INCOMPLETE_REPORT", "Give a reason for the decision.", ["reason"]);
    bump(c, { status: outcome });
    addEvent(c.id, actor.id, outcome, `${outcome === "approved" ? "Approved" : "Rejected"}: ${why}`, "info_requested", outcome);
    return claimView(claimRow(c.id)!, actor);
  });
}

export function assignGarage(actor: Actor, claimId: string, version: number, garageId: string): Claim {
  return tx(() => {
    const c = officerClaim(actor, claimId, version);
    if (c.status !== "in_review" && c.status !== "info_requested")
      throw fail(409, "INVALID_TRANSITION", "A garage can be assigned only while the claim is in review.");
    if (c.garage_id) throw fail(409, "CONFLICT", "A garage is already assigned.");
    if (c.officer_id !== actor.id) throw notMine();
    const garage = db().prepare("SELECT id, label FROM actors WHERE id = ? AND role = 'garage'").get(garageId) as
      | { id: string; label: string }
      | undefined;
    if (!garage) throw fail(404, "NOT_FOUND", "Garage not found.", ["garageId"]);
    bump(c, { garage_id: garage.id });
    addEvent(c.id, actor.id, "garage_assigned", `Garage assigned: ${garage.label}`);
    return claimView(claimRow(c.id)!, actor);
  });
}

export function listGarages(): Actor[] {
  return db().prepare("SELECT id, role, label FROM actors WHERE role = 'garage' ORDER BY id").all() as Actor[];
}

// ---------- garage ----------

function toJob(c: ClaimRow): Job {
  const fields = rowFields(loadDraftRow(c.draft_id)!);
  const estimate = estimateOf(c.id);
  return {
    claimId: c.id,
    vehicle: vehicleOf(fields.policyId),
    incidentType: fields.incidentType!,
    damageDescription: fields.description ?? "No description",
    version: c.version,
    ...(estimate ? { estimate } : {}),
  };
}

export function listJobs(garage: Actor): Job[] {
  const rows = db().prepare(`SELECT c.* FROM claims c WHERE c.garage_id = ? ${ORDER}`).all(garage.id) as ClaimRow[];
  return rows.map(toJob);
}

export function writeEstimate(garage: Actor, claimId: string, version: number, amountSen: number, note: string): Job {
  return tx(() => {
    const c = claimRow(claimId);
    if (!c || c.garage_id !== garage.id) throw new HttpError(errors.notFound());
    if (c.version !== version) throw stale();
    if (estimateOf(c.id)) throw fail(409, "CONFLICT", "An estimate has already been submitted for this job.");
    if (TERMINAL.includes(c.status)) throw fail(409, "INVALID_TRANSITION", "This claim is closed.");
    db().prepare("INSERT INTO estimates (claim_id, garage_id, amount_sen, note) VALUES (?, ?, ?, ?)").run(c.id, garage.id, amountSen, note);
    bump(c);
    addEvent(c.id, garage.id, "estimate", `Garage estimate: RM ${(amountSen / 100).toFixed(2)} · ${note}`);
    return toJob(claimRow(c.id)!);
  });
}
