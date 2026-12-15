// API acceptance checks from motor-claims-planning/qa/TEST-CASES.md (all API rows except chat A01–A04).
// Needs a running server on a FRESH seeded database with the clock pinned to 15 Dec 2026 10:00 MYT:
//   npm run build
//   CLAIMS_DB_PATH=/tmp/claims-test.sqlite CLAIMS_NOW=2026-12-15T02:00:00Z npx next start -H 127.0.0.1 -p 3010
//   npm run test:api            (BASE defaults to http://127.0.0.1:3010)
const BASE = process.env.BASE || "http://127.0.0.1:3010";
let pass = 0;
const failures = [];
function check(id, ok, info = "") {
  if (ok) pass++;
  else failures.push(`${id} ${info}`);
  console.log(`${ok ? "PASS" : "FAIL"} ${id}${info ? "  " + info : ""}`);
}

async function call(method, path, { body, cookie, origin = BASE, form } = {}) {
  const headers = {};
  if (body !== undefined) headers["content-type"] = "application/json";
  if (cookie) headers.cookie = cookie;
  if (origin) headers.origin = origin;
  const res = await fetch(BASE + "/api" + path, {
    method,
    headers,
    body: form ?? (body === undefined ? undefined : JSON.stringify(body)),
  });
  const setCookie = res.headers.get("set-cookie") ?? "";
  const m = setCookie.match(/claims_session=([^;]*)/);
  const type = res.headers.get("content-type") ?? "";
  const data = type.includes("json") ? await res.json() : Buffer.from(await res.arrayBuffer());
  return { status: res.status, data, setCookie, type, cc: res.headers.get("cache-control"), cookie: m?.[1] ? `claims_session=${m[1]}` : null };
}
const login = async (u, p) => (await call("POST", "/auth/login", { body: { username: u, password: p } })).cookie;

// ---------------- auth (U01–U03, L01–L03) ----------------
for (const [u, p, id] of [["father", "FatherDemo1!", "C1"], ["officer.blue", "BlueDemo1!", "O1"], ["garage.glass", "GlassDemo1!", "G1"]]) {
  const r = await call("POST", "/auth/login", { body: { username: u, password: p } });
  const me = await call("GET", "/auth/me", { cookie: r.cookie });
  check(`L01 ${u}`, r.status === 200 && /HttpOnly/i.test(r.setCookie) && /SameSite=Strict/i.test(r.setCookie) && me.data?.id === id);
}
{
  const a = await call("POST", "/auth/login", { body: { username: "father", password: "wrong" } });
  const b = await call("POST", "/auth/login", { body: { username: "nobody", password: "wrong" } });
  const c = await call("POST", "/auth/login", { body: { username: "father", password: "FatherDemo1!", role: "officer" } });
  check("L02", a.status === 401 && b.status === 401 && a.data.message === b.data.message && c.status === 400 && !a.cookie && !c.cookie);
}
{
  const f = await login("father", "FatherDemo1!");
  const out = await call("POST", "/auth/logout", { cookie: f });
  const after = await call("GET", "/auth/me", { cookie: f });
  check("L03 logout", out.status === 200 && /Max-Age=0/i.test(out.setCookie) && after.status === 401);
}
const C1 = await login("father", "FatherDemo1!");
const C2 = await login("neighbour", "NeighbourDemo2!");
const O1 = await login("officer.blue", "BlueDemo1!");
const O2 = await login("officer.green", "GreenDemo2!");
const G1 = await login("garage.glass", "GlassDemo1!");
const G2 = await login("garage.repair", "RepairDemo2!");
{
  const reg = await call("POST", "/auth/register", { body: { displayName: "Demo River", username: "river.demo", password: "RiverDemo3!" } });
  const pol = await call("GET", "/policies", { cookie: reg.cookie });
  const list = await call("GET", "/claims", { cookie: reg.cookie });
  check("U01", reg.status === 201 && pol.data.length === 1 && pol.data[0].glass && pol.data[0].driverRule === "permitted" && list.data.length === 0);
  const dup = await call("POST", "/auth/register", { body: { displayName: "X", username: "RIVER.DEMO", password: "RiverDemo3!" } });
  const par = await Promise.all([1, 2].map(() => call("POST", "/auth/register", { body: { displayName: "Demo Lake", username: "lake.demo", password: "LakeDemo4!" } })));
  check("U02", dup.status === 409 && par.map((r) => r.status).sort().join() === "201,409");
  const bad = await Promise.all([
    { displayName: " ", username: "blank.demo", password: "LongEnough1!" },
    { displayName: "S", username: "short.demo", password: "short" },
    { displayName: "S", username: "sneaky.demo", password: "LongEnough1!", role: "officer" },
  ].map((body) => call("POST", "/auth/register", { body })));
  check("U03", bad.every((r) => r.status === 400 && !r.cookie));
}
{
  const f = await call("GET", "/policies", { cookie: C1 });
  const n = await call("GET", "/policies", { cookie: C2 });
  check("BE1 policies scoped", f.data.map((p) => p.id).join() === "P1,P2" && n.data.map((p) => p.id).join() === "P3");
}

// ---------------- drafts (F01, F02, F05, S02, S03) ----------------
const baseline = {
  policyId: "P1", incidentType: "collision", occurredAt: "2026-12-15T08:00:00+08:00", location: "Demo Bay 3",
  description: "Right door dented", driverName: "Demo Son", driverRelation: "other", permission: "yes", drivable: "yes",
};
let draft;
{
  const blank = await call("POST", "/drafts", { body: {}, cookie: C1 });
  const patched = await call("PATCH", `/drafts/${blank.data.id}`, { body: { version: 1, fields: baseline }, cookie: C1 });
  const reload = await call("GET", `/drafts/${blank.data.id}`, { cookie: C1 });
  check("F01", blank.status === 201 && blank.data.missing.length === 8 && !blank.data.missing.includes("permission") && patched.status === 200 && patched.data.version === 2 &&
    reload.data.fields.location === "Demo Bay 3" && reload.data.photoIds.length === 0 && reload.data.hint.ruleIds[0] === "MATCH" &&
    /no-store/.test(reload.cc ?? ""), `${blank.status} ${patched.status} ${reload.data?.hint?.ruleIds}`);
  draft = reload.data;
}
{
  const empty = await call("PATCH", `/drafts/${draft.id}`, { body: { version: draft.version, fields: {} }, cookie: C1 });
  const role = await call("PATCH", `/drafts/${draft.id}`, { body: { version: draft.version, fields: { location: "X" }, role: "officer" }, cookie: C1 });
  const prio = await call("PATCH", `/drafts/${draft.id}`, { body: { version: draft.version, fields: { priority: "high" } }, cookie: C1 });
  const xo = await call("PATCH", `/drafts/${draft.id}`, { body: { version: draft.version, fields: { location: "X" } }, cookie: C1, origin: "http://evil.example" });
  const ws = await call("PATCH", `/drafts/${draft.id}`, { body: { version: draft.version, fields: { location: "   " } }, cookie: C1 });
  check("S03", empty.status === 400 && role.status === 400 && prio.status === 400 && xo.status === 403 && ws.status === 400,
    [empty, role, prio, xo, ws].map((r) => r.status).join());
}
{
  // S02 two tabs: first save wins, second (old version) gets 409, no partial write
  const t1 = await call("PATCH", `/drafts/${draft.id}`, { body: { version: draft.version, fields: { description: "Right door dented badly" } }, cookie: C1 });
  const t2 = await call("PATCH", `/drafts/${draft.id}`, { body: { version: draft.version, fields: { location: "Wrong place" } }, cookie: C1 });
  const now = await call("GET", `/drafts/${draft.id}`, { cookie: C1 });
  check("S02", t1.status === 200 && t2.status === 409 && t2.data.code === "STALE_VERSION" && now.data.fields.location === "Demo Bay 3" &&
    now.data.fields.description === "Right door dented badly");
  draft = now.data;
}
{
  // F05 photos
  const png = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a5bd0000000049454e44ae426082", "hex");
  const form = (bytes, type, name, version) => {
    const f = new FormData();
    f.append("version", String(version));
    f.append("file", new Blob([bytes], { type }), name);
    return f;
  };
  const up = await call("POST", `/drafts/${draft.id}/photos`, { form: form(png, "image/png", "car.png", draft.version), cookie: C1 });
  const photoId = up.data.photoIds?.[0];
  const get = await call("GET", `/photos/${photoId}`, { cookie: C1 });
  const big = await call("POST", `/drafts/${draft.id}/photos`, { form: form(Buffer.concat([png, Buffer.alloc(5 * 1024 * 1024)]), "image/png", "big.png", up.data.version), cookie: C1 });
  const txt = await call("POST", `/drafts/${draft.id}/photos`, { form: form(Buffer.from("not an image"), "image/png", "fake.png", up.data.version), cookie: C1 });
  const gif = await call("POST", `/drafts/${draft.id}/photos`, { form: form(Buffer.from("GIF89a...."), "image/gif", "a.gif", up.data.version), cookie: C1 });
  const after = await call("GET", `/drafts/${draft.id}`, { cookie: C1 });
  const otherPhoto = await call("GET", `/photos/${photoId}`, { cookie: C2 });
  const officerPre = await call("GET", `/photos/${photoId}`, { cookie: O1 });
  check("F05", up.status === 201 && up.data.version === draft.version + 1 && get.status === 200 && get.type === "image/png" &&
    Buffer.compare(get.data, png) === 0 && /no-store/.test(get.cc ?? "") && big.status === 413 && txt.status === 415 && gif.status === 415 &&
    after.data.version === up.data.version && after.data.photoIds.length === 1,
    [up.status, get.status, big.status, txt.status, gif.status].join());
  check("S01 photo scope", otherPhoto.status === 404 && officerPre.status === 404, `${otherPhoto.status} ${officerPre.status}`);
  draft = after.data;
  globalThis.photoId = photoId;
}
{
  // F02: incomplete / future / no confirmation
  const d = (await call("POST", "/drafts", { body: { ...baseline, location: undefined }, cookie: C1 })).data;
  const blankLoc = await call("POST", "/claims", { body: { draftId: d.id, version: d.version, reviewConfirmed: true }, cookie: C1 });
  const fut = (await call("POST", "/drafts", { body: { ...baseline, occurredAt: "2026-12-15T12:00:00+08:00" }, cookie: C1 })).data;
  const future = await call("POST", "/claims", { body: { draftId: fut.id, version: fut.version, reviewConfirmed: true }, cookie: C1 });
  const noConfirm = await call("POST", "/claims", { body: { draftId: draft.id, version: draft.version }, cookie: C1 });
  const list = await call("GET", "/claims", { cookie: C1 });
  check("F02", blankLoc.status === 422 && blankLoc.data.fields.includes("location") && future.status === 422 && future.data.fields.includes("occurredAt") &&
    noConfirm.status === 400 && list.data.length === 1 /* seeded CL10 only */, [blankLoc.status, future.status, noConfirm.status, list.data.length].join());
}
{
  // S01 drafts: C2 cannot read C1's draft; foreign policy rejected; officer cannot create drafts
  const r = await call("GET", `/drafts/${draft.id}`, { cookie: C2 });
  const foreign = await call("POST", "/drafts", { body: { policyId: "P3" }, cookie: C1 });
  const off = await call("POST", "/drafts", { body: {}, cookie: O1 });
  check("S01 drafts", r.status === 404 && foreign.status === 404 && off.status === 403, `${r.status} ${foreign.status} ${off.status}`);
}

// ---------------- submit (F03, F04) ----------------
let claim;
{
  const sub = { draftId: draft.id, version: draft.version, reviewConfirmed: true };
  const [a, b] = await Promise.all([call("POST", "/claims", { body: sub, cookie: C1 }), call("POST", "/claims", { body: sub, cookie: C1 })]);
  const late = await call("PATCH", `/drafts/${draft.id}`, { body: { version: draft.version, fields: { location: "X" } }, cookie: C1 });
  const photoLate = await call("POST", `/drafts/${draft.id}/photos`, { form: (() => { const f = new FormData(); f.append("version", String(draft.version)); f.append("file", new Blob([Buffer.from("x")]), "x.png"); return f; })(), cookie: C1 });
  const ids = [a.data.summary?.id, b.data.summary?.id];
  claim = a.data.summary ? a.data : b.data;
  const submittedEvents = claim.history.filter((e) => e.kind === "submitted").length;
  check("F04", [a.status, b.status].sort().join() === "200,201" && ids[0] === ids[1] && submittedEvents === 1 && late.status === 409 && photoLate.status === 409,
    `${a.status} ${b.status} late=${late.status}`);
  check("BE2 claim shape", claim.summary.status === "submitted" && claim.summary.priority === "normal" && claim.claimant === "Demo Father" &&
    claim.report.driverName === "Demo Son" && claim.photoIds.length === 1 && claim.history[0].actorLabel === "You" && !claim.history[0].fromStatus);
}
{
  const d = (await call("POST", "/drafts", { body: { ...baseline, policyId: "P2", incidentType: "windscreen", driverRelation: "holder", driverName: "Demo Father", permission: undefined }, cookie: C1 })).data;
  const s = await call("POST", "/claims", { body: { draftId: d.id, version: d.version, reviewConfirmed: true }, cookie: C1 });
  check("F03", d.hint.result === "unlisted" && s.status === 201 && s.data.summary.status === "submitted");
}

// ---------------- officer (O01–O07, S01) ----------------
{
  const q = await call("GET", "/claims", { cookie: O1 });
  const ids = q.data.map((c) => c.id);
  check("O01 urgency order", ids[0] === "CL11" && ids.indexOf("CL11") < ids.indexOf("CL10"), ids.join(","));
  // two same-priority, same-time items (clock pinned): ID breaks the tie
  const normals = q.data.filter((c) => c.priority === "normal" && c.submittedAt === q.data.at(-1).submittedAt).map((c) => c.id);
  check("O01 tie by ID", normals.length < 2 || normals.join() === [...normals].sort().join(), normals.join(","));
  const cust = await call("GET", "/claims", { cookie: C2 });
  check("S01 customer list scoped", cust.data.map((c) => c.id).join() === "CL11");
}
{
  const anon = await call("POST", `/claims/${claim.summary.id}/take`, { body: { version: 1 } });
  const cust = await call("POST", `/claims/${claim.summary.id}/take`, { body: { version: 1 }, cookie: C1 });
  const foreign = await call("GET", `/claims/${claim.summary.id}`, { cookie: C2 });
  const garage = await call("GET", `/claims/${claim.summary.id}`, { cookie: G1 });
  check("S01", anon.status === 401 && cust.status === 403 && foreign.status === 404 && garage.status === 403, [anon.status, cust.status, foreign.status, garage.status].join());
}
{
  // O02: decision on submitted → 409; O03: race to take
  const dec = await call("POST", `/claims/${claim.summary.id}/decision`, { body: { version: 1, outcome: "approved", reason: "x" }, cookie: O1 });
  const [t1, t2] = await Promise.all([
    call("POST", `/claims/${claim.summary.id}/take`, { body: { version: 1 }, cookie: O1 }),
    call("POST", `/claims/${claim.summary.id}/take`, { body: { version: 1 }, cookie: O2 }),
  ]);
  const view = await call("GET", `/claims/${claim.summary.id}`, { cookie: O1 });
  const takes = view.data.history.filter((e) => e.kind === "taken");
  check("O03", [t1.status, t2.status].sort().join() === "200,409" && takes.length === 1 && view.data.summary.status === "in_review", `${t1.status} ${t2.status}`);
  const winner = t1.status === 200 ? { cookie: O1, other: O2 } : { cookie: O2, other: O1 };
  globalThis.officer = winner;
  const decInReview = await call("POST", `/claims/${claim.summary.id}/decision`, { body: { version: view.data.summary.version, outcome: "approved", reason: "x" }, cookie: winner.cookie });
  check("O02", dec.status === 409 && decInReview.status === 409 && takes[0].fromStatus === "submitted" && takes[0].toStatus === "in_review", `${dec.status} ${decInReview.status}`);
  claim = view.data;
}
{
  const { cookie: mine, other } = globalThis.officer;
  const v = claim.summary.version;
  // O07: peer officer cannot request info
  const peer = await call("POST", `/claims/${claim.summary.id}/requests`, { body: { version: v, question: "Peer?" }, cookie: other });
  const blankQ = await call("POST", `/claims/${claim.summary.id}/requests`, { body: { version: v, question: "  " }, cookie: mine });
  const same = await call("GET", `/claims/${claim.summary.id}`, { cookie: mine });
  check("O07 peer refused", peer.status === 403 && blankQ.status === 422 && same.data.summary.version === v && same.data.history.length === claim.history.length);
  // peer officer may still inspect
  check("peer inspect", (await call("GET", `/claims/${claim.summary.id}`, { cookie: other })).status === 200);
  // assign garage G1 while in review
  const garages = await call("GET", "/garages", { cookie: mine });
  const asg = await call("POST", `/claims/${claim.summary.id}/garage`, { body: { version: v, garageId: "G1" }, cookie: mine });
  const asg2 = await call("POST", `/claims/${claim.summary.id}/garage`, { body: { version: asg.data.summary?.version, garageId: "G2" }, cookie: mine });
  check("garage assign", garages.data.map((g) => g.id).join() === "G1,G2" && asg.status === 200 && asg.data.garageId === "G1" && asg2.status === 409, `${asg.status} ${asg2.status}`);
  // O04: request info, customer replies
  const req = await call("POST", `/claims/${claim.summary.id}/requests`, { body: { version: asg.data.summary.version, question: "Which door was hit?" }, cookie: mine });
  const rid = req.data.requests?.[0]?.id;
  const custView = await call("GET", `/claims/${claim.summary.id}`, { cookie: C1 });
  // O05: decision before reply → 409
  const early = await call("POST", `/claims/${claim.summary.id}/decision`, { body: { version: req.data.summary.version, outcome: "approved", reason: "ok" }, cookie: mine });
  const wrongReq = await call("POST", `/claims/CL11/requests/${rid}/reply`, { body: { version: 1, answer: "x" }, cookie: C2 });
  const reply = await call("POST", `/claims/${claim.summary.id}/requests/${rid}/reply`, { body: { version: req.data.summary.version, answer: "The right front door." }, cookie: C1 });
  const reply2 = await call("POST", `/claims/${claim.summary.id}/requests/${rid}/reply`, { body: { version: reply.data.summary?.version, answer: "again" }, cookie: C1 });
  check("O04", req.status === 200 && req.data.summary.status === "info_requested" && custView.data.requests[0].question === "Which door was hit?" &&
    reply.status === 200 && reply.data.summary.status === "info_requested" && reply.data.requests[0].answer === "The right front door." &&
    reply.data.history.at(-1).kind === "replied" && !reply.data.history.at(-1).toStatus && reply2.status === 409,
    `${req.status} ${reply.status} ${reply2.status}`);
  check("O07 mismatched request 404", wrongReq.status === 404, `${wrongReq.status}`);
  // G01: G1 sees job, G2 none, estimate RM 450.00, status unchanged
  const jobs1 = await call("GET", "/garage/jobs", { cookie: G1 });
  const jobs2 = await call("GET", "/garage/jobs", { cookie: G2 });
  const job = jobs1.data.find((j) => j.claimId === claim.summary.id);
  const foreignJob = await call("POST", `/garage/jobs/${claim.summary.id}/estimate`, { body: { version: job.version, amountSen: 45000, note: "Door" }, cookie: G2 });
  const neg = await call("POST", `/garage/jobs/${claim.summary.id}/estimate`, { body: { version: job.version, amountSen: -5, note: "Door" }, cookie: G1 });
  const est = await call("POST", `/garage/jobs/${claim.summary.id}/estimate`, { body: { version: job.version, amountSen: 45000, note: "Replace right front door skin" }, cookie: G1 });
  const dupEst = await call("POST", `/garage/jobs/${claim.summary.id}/estimate`, { body: { version: est.data.version, amountSen: 100, note: "again" }, cookie: G1 });
  const afterEst = await call("GET", `/claims/${claim.summary.id}`, { cookie: C1 });
  check("G01", job && !("description" in job) && jobs2.data.length === 0 && est.status === 201 && est.data.estimate.amountSen === 45000 &&
    afterEst.data.estimate?.amountSen === 45000 && afterEst.data.summary.status === "info_requested" &&
    afterEst.data.history.some((e) => e.detail.includes("RM 450.00")), `${est.status}`);
  check("G02 part", foreignJob.status === 404 && neg.status === 400 && dupEst.status === 409, `${foreignJob.status} ${neg.status} ${dupEst.status}`);
  // O05: blank reason 422, then approve
  const v2 = afterEst.data.summary.version;
  const blankReason = await call("POST", `/claims/${claim.summary.id}/decision`, { body: { version: v2, outcome: "approved", reason: " " }, cookie: mine });
  const approve = await call("POST", `/claims/${claim.summary.id}/decision`, { body: { version: v2, outcome: "approved", reason: "Damage matches the report and estimate." }, cookie: mine });
  const decisions = approve.data.history?.filter((e) => e.kind === "approved").length;
  check("O05", early.status === 409 && blankReason.status === 422 && approve.status === 200 && approve.data.summary.status === "approved" && decisions === 1,
    `${early.status} ${blankReason.status} ${approve.status}`);
  // G02 after closure; O06-style edit after terminal
  const closedEst = await call("POST", `/garage/jobs/${claim.summary.id}/estimate`, { body: { version: approve.data.summary.version, amountSen: 1, note: "late" }, cookie: G1 });
  const again = await call("POST", `/claims/${claim.summary.id}/requests`, { body: { version: approve.data.summary.version, question: "More?" }, cookie: mine });
  check("terminal locked", closedEst.status === 409 && again.status === 409, `${closedEst.status} ${again.status}`);
  // L03 reload + history order; customer sees final reason
  const final = await call("GET", `/claims/${claim.summary.id}`, { cookie: C1 });
  const seqs = final.data.history.map((e) => e.seq);
  check("history", seqs.join() === [...seqs].sort((a, b) => a - b).join() && final.data.history.at(-1).detail.startsWith("Approved:") &&
    final.data.history.map((e) => e.kind).join() === "submitted,taken,garage_assigned,info_requested,replied,estimate,approved",
    final.data.history.map((e) => e.kind).join());
  const openQueue = await call("GET", "/claims", { cookie: mine });
  const allQueue = await call("GET", "/claims?view=all", { cookie: mine });
  const badQuery = await call("GET", "/claims?view=bogus", { cookie: mine });
  check("queue views", !openQueue.data.some((c) => c.id === claim.summary.id) && allQueue.data.some((c) => c.id === claim.summary.id) && badQuery.status === 400);
}
{
  // O06: CL11 take → request → reply → reject; then further actions 409
  const c0 = (await call("GET", "/claims/CL11", { cookie: O1 })).data;
  const t = await call("POST", "/claims/CL11/take", { body: { version: c0.summary.version }, cookie: O1 });
  const r = await call("POST", "/claims/CL11/requests", { body: { version: t.data.summary.version, question: "Is the wheel the only damage?" }, cookie: O1 });
  const a = await call("POST", `/claims/CL11/requests/${r.data.requests[0].id}/reply`, { body: { version: r.data.summary.version, answer: "Yes." }, cookie: C2 });
  const stale = await call("POST", "/claims/CL11/decision", { body: { version: r.data.summary.version, outcome: "rejected", reason: "Stale" }, cookie: O1 });
  const rej = await call("POST", "/claims/CL11/decision", { body: { version: a.data.summary.version, outcome: "rejected", reason: "Wheel damage predates the policy period." }, cookie: O1 });
  const again = await call("POST", "/claims/CL11/decision", { body: { version: rej.data.summary.version, outcome: "approved", reason: "Changed mind" }, cookie: O1 });
  const cust = await call("GET", "/claims/CL11", { cookie: C2 });
  check("O06", t.status === 200 && r.status === 200 && a.status === 200 && stale.status === 409 && stale.data.code === "STALE_VERSION" &&
    rej.status === 200 && again.status === 409 && cust.data.summary.status === "rejected" &&
    cust.data.history.at(-1).detail.includes("predates") && cust.data.history.some((e) => e.actorLabel === "Claims team"),
    [t.status, r.status, a.status, stale.status, rej.status, again.status].join());
}
{
  // officer photo access after submission
  const ph = await call("GET", `/photos/${globalThis.photoId}`, { cookie: O2 });
  check("officer photo after submit", ph.status === 200 && ph.type === "image/png");
}

console.log(`\n${pass} passed, ${failures.length} failed`);
if (failures.length) {
  console.log("Failures:\n  " + failures.join("\n  "));
  process.exit(1);
}
