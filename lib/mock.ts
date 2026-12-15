// In-browser mock of the HTTP contract (motor-claims-planning/api/openapi.yaml), for building the UI
// before the backend exists. Enabled only when NEXT_PUBLIC_USE_MOCKS=1.
// - Fictional data mirrors motor-claims-planning/data/demo.sql.
// - The fake "database" lives in localStorage so separate tabs (customer / officer / garage) share it.
// - The signed-in mock actor lives in sessionStorage, so each tab can be a different role.
// - It is NOT a security boundary. The real server enforces every rule.

import type {
  Actor,
  ApiErrorBody,
  Claim,
  ClaimEvent,
  Draft,
  Fields,
  Hint,
  InfoRequest,
  Job,
  Policy,
  Priority,
  Role,
  Status,
  Summary,
} from "./types";

interface DraftRow {
  id: string;
  ownerId: string;
  version: number;
  fields: Fields;
  photoIds: string[];
  frozen: boolean;
}
interface ClaimRow {
  id: string;
  draftId: string;
  status: Status;
  version: number;
  officerId?: string;
  garageId?: string;
  priority: Priority;
  submittedAt: string;
  requests: InfoRequest[];
  estimate?: { amountSen: number; note: string; garageId: string };
}
interface EventRow extends Omit<ClaimEvent, "actorLabel"> {
  claimId: string;
  actorId: string;
}
interface DB {
  actors: Actor[];
  creds: { actorId: string; username: string; password: string }[];
  policies: (Policy & { ownerId: string })[];
  drafts: DraftRow[];
  claims: ClaimRow[];
  events: EventRow[];
  nextId: number;
}

const DB_KEY = "claims-express:mockdb:v1";
const ACTOR_KEY = "claims-express:mockactor";

function seed(): DB {
  return {
    actors: [
      { id: "C1", role: "customer", label: "Demo Father" },
      { id: "C2", role: "customer", label: "Demo Neighbour" },
      { id: "O1", role: "officer", label: "Officer Blue" },
      { id: "O2", role: "officer", label: "Officer Green" },
      { id: "G1", role: "garage", label: "Demo Glass & Body" },
      { id: "G2", role: "garage", label: "Demo Repairs" },
    ],
    // Public fictional demo passwords from motor-claims-planning/README.md (mock only; real server hashes).
    creds: [
      { actorId: "C1", username: "father", password: "FatherDemo1!" },
      { actorId: "C2", username: "neighbour", password: "NeighbourDemo2!" },
      { actorId: "O1", username: "officer.blue", password: "BlueDemo1!" },
      { actorId: "O2", username: "officer.green", password: "GreenDemo2!" },
      { actorId: "G1", username: "garage.glass", password: "GlassDemo1!" },
      { actorId: "G2", username: "garage.repair", password: "RepairDemo2!" },
    ],
    policies: [
      { id: "P1", ownerId: "C1", vehicle: "DEMO-CAR-A", validFrom: "2026-01-01", validThrough: "2026-12-31", collision: true, glass: true, driverRule: "permitted" },
      { id: "P2", ownerId: "C1", vehicle: "DEMO-CAR-B", validFrom: "2026-01-01", validThrough: "2026-12-31", collision: true, glass: false, driverRule: "holder_only" },
      { id: "P3", ownerId: "C2", vehicle: "DEMO-CAR-C", validFrom: "2026-01-01", validThrough: "2026-12-31", collision: true, glass: true, driverRule: "permitted" },
    ],
    drafts: [
      { id: "D10", ownerId: "C1", version: 1, frozen: true, photoIds: [], fields: { policyId: "P1", incidentType: "windscreen", occurredAt: "2026-12-14T00:30:00Z", location: "Demo Bay 1", description: "Small glass chip", driverName: "Demo Father", driverRelation: "holder", drivable: "yes" } },
      { id: "D11", ownerId: "C2", version: 1, frozen: true, photoIds: [], fields: { policyId: "P3", incidentType: "collision", occurredAt: "2026-12-14T02:00:00Z", location: "Demo Bay 2", description: "Front wheel damaged", driverName: "Demo Neighbour", driverRelation: "holder", drivable: "no" } },
    ],
    claims: [
      { id: "CL10", draftId: "D10", status: "submitted", version: 1, priority: "normal", submittedAt: "2026-12-14T01:05:00Z", requests: [] },
      { id: "CL11", draftId: "D11", status: "submitted", version: 1, priority: "high", submittedAt: "2026-12-14T02:15:00Z", requests: [] },
    ],
    events: [
      { seq: 1, claimId: "CL10", kind: "submitted", actorId: "C1", at: "2026-12-14T01:05:00Z", toStatus: "submitted", detail: "Report submitted" },
      { seq: 2, claimId: "CL11", kind: "submitted", actorId: "C2", at: "2026-12-14T02:15:00Z", toStatus: "submitted", detail: "Report submitted" },
    ],
    nextId: 20,
  };
}

function load(): DB {
  const raw = localStorage.getItem(DB_KEY);
  if (raw) {
    try {
      return JSON.parse(raw) as DB;
    } catch {
      /* fall through to reseed */
    }
  }
  const db = seed();
  save(db);
  return db;
}
function save(db: DB) {
  localStorage.setItem(DB_KEY, JSON.stringify(db));
}

/** Reset the mock data to the seed (exposed on the login page in mock mode). */
export function resetMockData() {
  localStorage.removeItem(DB_KEY);
  Object.keys(localStorage)
    .filter((k) => k.startsWith("mockphoto:"))
    .forEach((k) => localStorage.removeItem(k));
}

type Res = { status: number; data?: unknown };
const ok = (data: unknown, status = 200): Res => ({ status, data });
const fail = (status: number, code: ApiErrorBody["code"], message: string, fields?: string[]): Res => ({
  status,
  data: { code, message, ...(fields ? { fields } : {}) },
});
const STALE = () => fail(409, "STALE_VERSION", "This claim changed. Refresh to see the latest update.");

// ---------- domain helpers (mirror backend/data-rules and claim-workflow) ----------

function klDate(iso: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kuala_Lumpur" }).format(new Date(iso));
}

function hintFor(db: DB, ownerId: string, f: Fields): Hint {
  const inputMissing = (["policyId", "occurredAt", "incidentType"] as const).filter((k) => !f[k]);
  if (inputMissing.length)
    return { result: "review", explanation: "Add the car, the incident type and when it happened to see a coverage hint.", ruleIds: ["INPUT"], missing: inputMissing };
  const p = db.policies.find((x) => x.id === f.policyId && x.ownerId === ownerId);
  if (!p) return { result: "review", explanation: "Choose one of your own cars.", ruleIds: ["INPUT"], missing: ["policyId"] };
  const d = klDate(f.occurredAt!);
  if (d < p.validFrom || d > p.validThrough)
    return { result: "unlisted", explanation: `The incident date is outside the policy period (${p.validFrom} to ${p.validThrough}).`, ruleIds: ["PERIOD"], missing: [] };
  if ((f.incidentType === "collision" && !p.collision) || (f.incidentType === "windscreen" && !p.glass))
    return { result: "unlisted", explanation: `${p.vehicle} does not list ${f.incidentType === "windscreen" ? "windscreen" : "collision"} cover.`, ruleIds: ["BENEFIT"], missing: [] };
  if (!f.driverRelation)
    return { result: "review", explanation: "Tell us who was driving so the driver rule can be checked.", ruleIds: ["DRIVER"], missing: ["driverRelation"] };
  if (f.driverRelation === "other" && p.driverRule === "holder_only")
    return { result: "review", explanation: `${p.vehicle} covers the policyholder driving only. An officer will check this.`, ruleIds: ["DRIVER"], missing: [] };
  if (f.driverRelation === "other" && f.permission !== "yes")
    return { result: "review", explanation: "Another person drove without confirmed permission. An officer will check this.", ruleIds: ["DRIVER"], missing: f.permission ? [] : ["permission"] };
  return {
    result: "possible",
    explanation: `${p.vehicle} lists ${f.incidentType} cover and the driver rule is met. An officer reviews every report.`,
    ruleIds: ["MATCH"],
    missing: [],
  };
}

function missingFor(f: Fields): string[] {
  const blank = (v?: string) => !v || !v.trim();
  const m: string[] = [];
  if (blank(f.policyId)) m.push("policyId");
  if (!f.incidentType) m.push("incidentType");
  if (blank(f.occurredAt)) m.push("occurredAt");
  if (blank(f.location)) m.push("location");
  if (blank(f.description)) m.push("description");
  if (!f.driverRelation) m.push("driverRelation");
  if (blank(f.driverName)) m.push("driverName");
  if (f.driverRelation === "other" && !f.permission) m.push("permission");
  if (!f.drivable) m.push("drivable");
  return m;
}

function toDraft(db: DB, d: DraftRow): Draft {
  return { id: d.id, version: d.version, fields: d.fields, photoIds: d.photoIds, missing: missingFor(d.fields), hint: hintFor(db, d.ownerId, d.fields) };
}

function sortClaims(a: ClaimRow, b: ClaimRow) {
  const pa = a.priority === "high" ? 0 : 1;
  const pb = b.priority === "high" ? 0 : 1;
  return pa - pb || a.submittedAt.localeCompare(b.submittedAt) || a.id.localeCompare(b.id);
}

function summary(db: DB, c: ClaimRow): Summary {
  const d = db.drafts.find((x) => x.id === c.draftId)!;
  const p = db.policies.find((x) => x.id === d.fields.policyId);
  return {
    id: c.id,
    status: c.status,
    version: c.version,
    submittedAt: c.submittedAt,
    priority: c.priority,
    vehicle: p?.vehicle ?? "Unknown car",
    incidentType: d.fields.incidentType!,
    ...(c.officerId ? { officerId: c.officerId } : {}),
  };
}

function claimView(db: DB, c: ClaimRow, viewer: Actor): Claim {
  const d = db.drafts.find((x) => x.id === c.draftId)!;
  const label = (id: string) => {
    const a = db.actors.find((x) => x.id === id);
    if (!a) return "Unknown";
    if (viewer.role === "customer") return a.id === viewer.id ? "You" : a.role === "officer" ? "Claims team" : a.label;
    return a.label;
  };
  return {
    summary: summary(db, c),
    report: d.fields,
    claimant: db.actors.find((a) => a.id === d.ownerId)!.label,
    history: db.events
      .filter((e) => e.claimId === c.id)
      .sort((a, b) => a.seq - b.seq)
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      .map(({ claimId, actorId, ...e }) => ({ ...e, actorLabel: label(actorId) })),
    requests: c.requests,
    photoIds: d.photoIds,
    ...(c.garageId ? { garageId: c.garageId } : {}),
    ...(c.estimate ? { estimate: { amountSen: c.estimate.amountSen, note: c.estimate.note } } : {}),
  };
}

function addEvent(db: DB, claimId: string, actorId: string, kind: string, detail: string, from?: Status, to?: Status) {
  const seq = db.events.reduce((m, e) => Math.max(m, e.seq), 0) + 1;
  db.events.push({ seq, claimId, actorId, kind, detail, at: new Date().toISOString(), ...(from ? { fromStatus: from } : {}), ...(to ? { toStatus: to } : {}) });
}

const nid = (db: DB, prefix: string) => `${prefix}${db.nextId++}`;

// ---------- router ----------

export async function mockFetch(method: string, fullPath: string, body: unknown): Promise<Res> {
  await new Promise((r) => setTimeout(r, 150)); // feel like a network
  const db = load();
  const [path, qs] = fullPath.split("?");
  const query = new URLSearchParams(qs ?? "");
  const seg = path.split("/").filter(Boolean).map(decodeURIComponent);
  const b = (body ?? {}) as Record<string, unknown>;
  const actorId = sessionStorage.getItem(ACTOR_KEY);
  const me = db.actors.find((a) => a.id === actorId) ?? null;
  const need = (...roles: Role[]): Res | null => {
    if (!me) return fail(401, "UNAUTHENTICATED", "Please sign in.");
    if (!roles.includes(me.role)) return fail(403, "ROLE_FORBIDDEN", "You don't have access to this.");
    return null;
  };
  const done = (r: Res) => {
    save(db);
    return r;
  };

  // ----- auth -----
  if (seg[0] === "auth") {
    if (seg[1] === "login" && method === "POST") {
      const c = db.creds.find((x) => x.username === String(b.username ?? "").toLowerCase() && x.password === b.password);
      if (!c) return fail(401, "UNAUTHENTICATED", "Username or password is incorrect.");
      sessionStorage.setItem(ACTOR_KEY, c.actorId);
      return ok(db.actors.find((a) => a.id === c.actorId));
    }
    if (seg[1] === "register" && method === "POST") {
      const displayName = String(b.displayName ?? "").trim();
      const username = String(b.username ?? "").toLowerCase();
      const password = String(b.password ?? "");
      if (!displayName || displayName.length > 80 || !/^[a-z0-9._-]{3,40}$/.test(username) || password.length < 8 || password.length > 128)
        return fail(400, "BAD_INPUT", "Check the highlighted fields.");
      if (db.creds.some((c) => c.username === username)) return fail(409, "CONFLICT", "That username is taken.");
      const id = nid(db, "C");
      const actor: Actor = { id, role: "customer", label: displayName };
      db.actors.push(actor);
      db.creds.push({ actorId: id, username, password });
      const pid = nid(db, "P");
      db.policies.push({ id: pid, ownerId: id, vehicle: `DEMO-CAR-${pid}`, validFrom: "2026-01-01", validThrough: "2026-12-31", collision: true, glass: true, driverRule: "permitted" });
      sessionStorage.setItem(ACTOR_KEY, id);
      return done(ok(actor, 201));
    }
    if (seg[1] === "me") return me ? ok(me) : fail(401, "UNAUTHENTICATED", "Please sign in.");
    if (seg[1] === "logout") {
      sessionStorage.removeItem(ACTOR_KEY);
      return ok(undefined);
    }
  }

  // ----- policies -----
  if (seg[0] === "policies") {
    const g = need("customer");
    if (g) return g;
    return ok(db.policies.filter((p) => p.ownerId === me!.id).map((p) => ({ id: p.id, vehicle: p.vehicle, validFrom: p.validFrom, validThrough: p.validThrough, collision: p.collision, glass: p.glass, driverRule: p.driverRule })));
  }

  // ----- drafts -----
  if (seg[0] === "drafts") {
    const g = need("customer");
    if (g) return g;
    if (seg.length === 1 && method === "POST") {
      const fields = b as Fields;
      if (fields.policyId && !db.policies.some((p) => p.id === fields.policyId && p.ownerId === me!.id))
        return fail(404, "NOT_FOUND", "Not found.");
      const d: DraftRow = { id: nid(db, "D"), ownerId: me!.id, version: 1, fields, photoIds: [], frozen: false };
      db.drafts.push(d);
      return done(ok(toDraft(db, d), 201));
    }
    const d = db.drafts.find((x) => x.id === seg[1] && x.ownerId === me!.id);
    if (!d) return fail(404, "NOT_FOUND", "Not found.");
    if (seg.length === 2 && method === "GET") return ok(toDraft(db, d));
    if (d.frozen) return fail(409, "CONFLICT", "This report has already been submitted.");
    if (b.version !== d.version) return fail(409, "STALE_VERSION", "This report changed in another tab. Refresh to see the latest version.");
    if (seg.length === 2 && method === "PATCH") {
      const fields = (b.fields ?? {}) as Fields;
      if (fields.policyId && !db.policies.some((p) => p.id === fields.policyId && p.ownerId === me!.id))
        return fail(404, "NOT_FOUND", "Not found.");
      d.fields = { ...d.fields, ...fields };
      for (const k of Object.keys(d.fields) as (keyof Fields)[]) {
        const v = d.fields[k];
        if (v === undefined || (typeof v === "string" && !v.trim())) delete d.fields[k];
      }
      d.version++;
      return done(ok(toDraft(db, d)));
    }
    if (seg[2] === "photos" && method === "POST") {
      const file = b.file as File;
      if (!file) return fail(400, "BAD_INPUT", "Choose a photo.");
      if (file.size > 5 * 1024 * 1024) return fail(413, "FILE_TOO_LARGE", "Photos must be 5 MB or smaller.");
      if (!["image/jpeg", "image/png"].includes(file.type)) return fail(415, "UNSUPPORTED_FILE", "Use a JPEG or PNG photo.");
      const dataUrl = await new Promise<string>((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(String(r.result));
        r.onerror = rej;
        r.readAsDataURL(file);
      });
      const pid = nid(db, "PH");
      try {
        localStorage.setItem(`mockphoto:${pid}`, dataUrl);
      } catch {
        return fail(413, "FILE_TOO_LARGE", "The mock store is full. Try a smaller photo.");
      }
      d.photoIds.push(pid);
      d.version++;
      return done(ok(toDraft(db, d), 201));
    }
  }

  // ----- chat (mock has no AI: behaves as if the key is missing) -----
  if (seg[0] === "chat") {
    const g = need("customer");
    if (g) return g;
    return fail(503, "AI_UNAVAILABLE", "Chat is unavailable right now. You can still use the report form.");
  }

  // ----- claims -----
  if (seg[0] === "claims") {
    if (seg.length === 1 && method === "POST") {
      const g = need("customer");
      if (g) return g;
      if (b.reviewConfirmed !== true) return fail(400, "BAD_INPUT", "Confirm you have reviewed the report.");
      const d = db.drafts.find((x) => x.id === b.draftId && x.ownerId === me!.id);
      if (!d) return fail(404, "NOT_FOUND", "Not found.");
      const existing = db.claims.find((c) => c.draftId === d.id);
      if (existing) return ok(claimView(db, existing, me!), 200);
      if (b.version !== d.version) return fail(409, "STALE_VERSION", "This report changed. Refresh to see the latest version.");
      const missing = missingFor(d.fields);
      if (d.fields.occurredAt && new Date(d.fields.occurredAt).getTime() > Date.now()) missing.push("occurredAt");
      if (missing.length) return fail(422, "INCOMPLETE_REPORT", "Some details are missing or invalid.", missing);
      d.frozen = true;
      const c: ClaimRow = { id: nid(db, "CL"), draftId: d.id, status: "submitted", version: 1, priority: d.fields.drivable === "no" ? "high" : "normal", submittedAt: new Date().toISOString(), requests: [] };
      db.claims.push(c);
      addEvent(db, c.id, me!.id, "submitted", "Report submitted", undefined, "submitted");
      return done(ok(claimView(db, c, me!), 201));
    }

    if (seg.length === 1 && method === "GET") {
      const g = need("customer", "officer");
      if (g) return g;
      let rows = db.claims;
      if (me!.role === "customer") rows = rows.filter((c) => db.drafts.find((d) => d.id === c.draftId)?.ownerId === me!.id);
      const status = query.get("status") as Status | null;
      if (status) rows = rows.filter((c) => c.status === status);
      else if (me!.role === "officer" && query.get("view") !== "all") rows = rows.filter((c) => c.status !== "approved" && c.status !== "rejected");
      return ok([...rows].sort(sortClaims).map((c) => summary(db, c)));
    }

    const c = db.claims.find((x) => x.id === seg[1]);
    const g = need("customer", "officer");
    if (g) return g;
    // Officer-only commands: role check comes before scope (customer gets 403, as in QA S01).
    const isReply = seg[2] === "requests" && seg[4] === "reply";
    if (method === "POST" && !isReply && me!.role !== "officer") return fail(403, "ROLE_FORBIDDEN", "You don't have access to this.");
    const owner = c ? db.drafts.find((d) => d.id === c.draftId)?.ownerId : undefined;
    if (!c || (me!.role === "customer" && owner !== me!.id)) return fail(404, "NOT_FOUND", "Not found.");

    if (seg.length === 2 && method === "GET") return ok(claimView(db, c, me!));

    // customer reply
    if (seg[2] === "requests" && seg[4] === "reply" && method === "POST") {
      if (me!.role !== "customer") return fail(403, "ROLE_FORBIDDEN", "Only the customer can reply.");
      const r = c.requests.find((x) => x.id === seg[3]);
      if (!r) return fail(404, "NOT_FOUND", "Not found.");
      if (b.version !== c.version) return STALE();
      if (c.status !== "info_requested" || r.answer) return fail(409, "INVALID_TRANSITION", "This question has already been answered.");
      const answer = String(b.answer ?? "").trim();
      if (!answer) return fail(422, "INCOMPLETE_REPORT", "Write a reply first.", ["answer"]);
      r.answer = answer;
      c.version++;
      addEvent(db, c.id, me!.id, "replied", `Customer replied: ${answer}`);
      return done(ok(claimView(db, c, me!)));
    }

    // officer commands
    if (me!.role !== "officer") return fail(403, "ROLE_FORBIDDEN", "You don't have access to this.");
    if (b.version !== c.version) return STALE();
    const mine = c.officerId === me!.id;

    if (seg[2] === "take") {
      if (c.status !== "submitted" || c.officerId) return fail(409, "INVALID_TRANSITION", "This claim has already been taken.");
      c.officerId = me!.id;
      c.status = "in_review";
      c.version++;
      addEvent(db, c.id, me!.id, "taken", "Claim taken for review", "submitted", "in_review");
      return done(ok(claimView(db, c, me!)));
    }
    if (seg[2] === "requests" && seg.length === 3) {
      if (c.officerId && !mine) return fail(403, "ROLE_FORBIDDEN", "Only the assigned officer can do this.");
      if (c.status !== "in_review") return fail(409, "INVALID_TRANSITION", "You can only ask a question while the claim is in review.");
      if (!mine) return fail(403, "ROLE_FORBIDDEN", "Only the assigned officer can do this.");
      const question = String(b.question ?? "").trim();
      if (!question) return fail(422, "INCOMPLETE_REPORT", "Write a question first.", ["question"]);
      c.requests.push({ id: nid(db, "R"), question });
      c.status = "info_requested";
      c.version++;
      addEvent(db, c.id, me!.id, "info_requested", `More information requested: ${question}`, "in_review", "info_requested");
      return done(ok(claimView(db, c, me!)));
    }
    if (seg[2] === "decision") {
      if (c.officerId && !mine) return fail(403, "ROLE_FORBIDDEN", "Only the assigned officer can do this.");
      const answered = c.requests.length > 0 && c.requests.every((r) => r.answer);
      if (c.status !== "info_requested" || !answered)
        return fail(409, "INVALID_TRANSITION", "A decision needs an answered information request first.");
      if (!mine) return fail(403, "ROLE_FORBIDDEN", "Only the assigned officer can do this.");
      const reason = String(b.reason ?? "").trim();
      if (!reason) return fail(422, "INCOMPLETE_REPORT", "Give a reason for the decision.", ["reason"]);
      const outcome = b.outcome === "approved" ? "approved" : "rejected";
      c.status = outcome;
      c.version++;
      addEvent(db, c.id, me!.id, outcome, `${outcome === "approved" ? "Approved" : "Rejected"}: ${reason}`, "info_requested", outcome);
      return done(ok(claimView(db, c, me!)));
    }
    if (seg[2] === "garage") {
      if (c.officerId && !mine) return fail(403, "ROLE_FORBIDDEN", "Only the assigned officer can do this.");
      if (c.status === "approved" || c.status === "rejected") return fail(409, "INVALID_TRANSITION", "This claim is closed.");
      if (c.garageId) return fail(409, "CONFLICT", "A garage is already assigned.");
      if (!mine) return fail(403, "ROLE_FORBIDDEN", "Take the claim before assigning a garage.");
      const garage = db.actors.find((a) => a.id === b.garageId && a.role === "garage");
      if (!garage) return fail(404, "NOT_FOUND", "Garage not found.");
      c.garageId = garage.id;
      c.version++;
      addEvent(db, c.id, me!.id, "garage_assigned", `Garage assigned: ${garage.label}`);
      return done(ok(claimView(db, c, me!)));
    }
  }

  // ----- garages / garage jobs -----
  if (seg[0] === "garages") {
    const g = need("officer");
    if (g) return g;
    return ok(db.actors.filter((a) => a.role === "garage"));
  }
  if (seg[0] === "garage" && seg[1] === "jobs") {
    const g = need("garage");
    if (g) return g;
    const toJob = (c: ClaimRow): Job => {
      const d = db.drafts.find((x) => x.id === c.draftId)!;
      return {
        claimId: c.id,
        vehicle: summary(db, c).vehicle,
        incidentType: d.fields.incidentType!,
        damageDescription: d.fields.description ?? "",
        version: c.version,
        ...(c.estimate ? { estimate: { amountSen: c.estimate.amountSen, note: c.estimate.note } } : {}),
      };
    };
    if (seg.length === 2 && method === "GET") return ok(db.claims.filter((c) => c.garageId === me!.id).sort(sortClaims).map(toJob));
    if (seg[3] === "estimate" && method === "POST") {
      const c = db.claims.find((x) => x.id === seg[2] && x.garageId === me!.id);
      if (!c) return fail(404, "NOT_FOUND", "Not found.");
      const amountSen = b.amountSen;
      if (typeof amountSen !== "number" || !Number.isInteger(amountSen) || amountSen < 1) return fail(400, "BAD_INPUT", "Enter a positive amount.", ["amountSen"]);
      const note = String(b.note ?? "").trim();
      if (!note) return fail(400, "BAD_INPUT", "Add a note.", ["note"]);
      if (b.version !== c.version) return STALE();
      if (c.estimate) return fail(409, "CONFLICT", "An estimate has already been submitted for this job.");
      if (c.status === "approved" || c.status === "rejected") return fail(409, "INVALID_TRANSITION", "This claim is closed.");
      c.estimate = { amountSen, note, garageId: me!.id };
      c.version++;
      addEvent(db, c.id, me!.id, "estimate", `Garage estimate: RM ${(amountSen / 100).toFixed(2)} · ${note}`);
      save(db);
      return ok(toJob(c), 201);
    }
  }

  return fail(404, "NOT_FOUND", "Not found.");
}
