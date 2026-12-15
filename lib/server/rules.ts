// Pure domain rules shared by drafts, submission and (later) the AI routes.
// No imports with runtime effects, so unit tests can load this file directly with Node.
import type { Fields, Hint, Policy } from "@/lib/types";

/** Calendar date (YYYY-MM-DD) of an instant in Asia/Kuala_Lumpur. */
export function klDate(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kuala_Lumpur" }).format(new Date(iso));
}

const blank = (v?: string) => !v || !v.trim();

/** Fields still needed before submission, in form order. */
export function missingFields(f: Fields): string[] {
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

/**
 * Coverage hint (backend/data-rules): INPUT → PERIOD → BENEFIT → DRIVER → MATCH, first conclusive wins.
 * `policy` must already be scoped to the signed-in owner; pass null when it is missing or foreign.
 * The hint never decides a claim and never blocks submission.
 */
export function coverageHint(f: Fields, policy: Policy | null): Hint {
  const inputMissing = (["policyId", "occurredAt", "incidentType"] as const).filter((k) => blank(f[k]));
  if (inputMissing.length)
    return {
      result: "review",
      explanation: "Add the car, the incident type and when it happened to see a coverage hint.",
      ruleIds: ["INPUT"],
      missing: [...inputMissing],
    };
  if (!policy)
    return { result: "review", explanation: "Choose one of your own cars.", ruleIds: ["INPUT"], missing: ["policyId"] };

  const day = klDate(f.occurredAt!);
  if (day < policy.validFrom || day > policy.validThrough)
    return {
      result: "unlisted",
      explanation: `The incident date is outside the policy period (${policy.validFrom} to ${policy.validThrough}).`,
      ruleIds: ["PERIOD"],
      missing: [],
    };

  const listed = f.incidentType === "collision" ? policy.collision : policy.glass;
  if (!listed)
    return {
      result: "unlisted",
      explanation: `${policy.vehicle} does not list ${f.incidentType === "windscreen" ? "windscreen" : "collision"} cover.`,
      ruleIds: ["BENEFIT"],
      missing: [],
    };

  if (!f.driverRelation)
    return {
      result: "review",
      explanation: "Tell us who was driving so the driver rule can be checked.",
      ruleIds: ["DRIVER"],
      missing: ["driverRelation"],
    };
  if (f.driverRelation === "other" && policy.driverRule === "holder_only")
    return {
      result: "review",
      explanation: `${policy.vehicle} covers the policyholder driving only. An officer will check this.`,
      ruleIds: ["DRIVER"],
      missing: [],
    };
  if (f.driverRelation === "other" && f.permission !== "yes")
    return {
      result: "review",
      explanation: "Another person drove without confirmed permission. An officer will check this.",
      ruleIds: ["DRIVER"],
      missing: f.permission ? [] : ["permission"],
    };

  return {
    result: "possible",
    explanation: `${policy.vehicle} lists ${f.incidentType} cover and the driver rule is met. An officer reviews every report.`,
    ruleIds: ["MATCH"],
    missing: [],
  };
}

/** Priority is set on the server at submission: not drivable → high. */
export function priorityFor(f: Fields): "high" | "normal" {
  return f.drivable === "no" ? "high" : "normal";
}
