// Unit tests R01–R04 (qa/TEST-CASES.md) for the coverage hint. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { coverageHint, missingFields, priorityFor } from "../lib/server/rules.ts";

const P1 = { id: "P1", vehicle: "DEMO-CAR-A", validFrom: "2026-01-01", validThrough: "2026-12-31", collision: true, glass: true, driverRule: "permitted" };
const P2 = { id: "P2", vehicle: "DEMO-CAR-B", validFrom: "2026-01-01", validThrough: "2026-12-31", collision: true, glass: false, driverRule: "holder_only" };

const baseline = {
  policyId: "P1",
  incidentType: "collision",
  occurredAt: "2026-12-15T08:00:00+08:00",
  location: "Demo Bay 3",
  description: "Right door dented",
  driverName: "Demo Son",
  driverRelation: "other",
  permission: "yes",
  drivable: "yes",
};

test("R01 baseline is possible/MATCH; permission unknown becomes review/DRIVER", () => {
  assert.deepEqual([coverageHint(baseline, P1).result, coverageHint(baseline, P1).ruleIds], ["possible", ["MATCH"]]);
  const h = coverageHint({ ...baseline, permission: "unknown" }, P1);
  assert.equal(h.result, "review");
  assert.deepEqual(h.ruleIds, ["DRIVER"]);
  assert.deepEqual(missingFields(baseline), []);
});

test("R02 P2 holder: windscreen unlisted/BENEFIT, collision possible/MATCH", () => {
  const holder = { ...baseline, policyId: "P2", driverRelation: "holder", driverName: "Demo Father", permission: undefined };
  const glass = coverageHint({ ...holder, incidentType: "windscreen" }, P2);
  assert.deepEqual([glass.result, glass.ruleIds], ["unlisted", ["BENEFIT"]]);
  const col = coverageHint(holder, P2);
  assert.deepEqual([col.result, col.ruleIds], ["possible", ["MATCH"]]);
});

test("R03 inclusive end date in MYT; next day is unlisted/PERIOD", () => {
  const last = coverageHint({ ...baseline, occurredAt: "2026-12-31T23:59:00+08:00" }, P1);
  assert.equal(last.result, "possible");
  const after = coverageHint({ ...baseline, occurredAt: "2027-01-01T00:00:00+08:00" }, P1);
  assert.deepEqual([after.result, after.ruleIds], ["unlisted", ["PERIOD"]]);
  // 2026-12-31T16:30Z is already Jan 1 in Kuala Lumpur.
  assert.equal(coverageHint({ ...baseline, occurredAt: "2026-12-31T16:30:00Z" }, P1).ruleIds[0], "PERIOD");
});

test("R04 missing date → review/INPUT; P2 with another driver → review/DRIVER", () => {
  const noDate = coverageHint({ ...baseline, occurredAt: undefined }, P1);
  assert.deepEqual([noDate.result, noDate.ruleIds, noDate.missing], ["review", ["INPUT"], ["occurredAt"]]);
  const other = coverageHint({ ...baseline, policyId: "P2" }, P2);
  assert.deepEqual([other.result, other.ruleIds], ["review", ["DRIVER"]]);
});

test("foreign or unknown policy never matches", () => {
  const h = coverageHint(baseline, null);
  assert.deepEqual([h.result, h.ruleIds, h.missing], ["review", ["INPUT"], ["policyId"]]);
});

test("whitespace counts as empty; other driver needs permission", () => {
  assert.deepEqual(missingFields({ ...baseline, location: "   " }), ["location"]);
  assert.deepEqual(missingFields({ ...baseline, permission: undefined }), ["permission"]);
});

test("priority: not drivable → high", () => {
  assert.equal(priorityFor({ drivable: "no" }), "high");
  assert.equal(priorityFor({ drivable: "unknown" }), "normal");
});
