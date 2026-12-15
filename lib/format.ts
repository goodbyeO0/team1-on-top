import type { Claim, IncidentType, Priority, Status } from "./types";

const TZ = "Asia/Kuala_Lumpur";

export const STATUS_LABEL: Record<Status, string> = {
  submitted: "Submitted",
  in_review: "In review",
  info_requested: "Info requested",
  approved: "Approved",
  rejected: "Rejected",
};

/** Plain-language line shown to the customer. */
export const STATUS_CUSTOMER_TEXT: Record<Status, string> = {
  submitted: "We've received your report. A claims officer will pick it up soon.",
  in_review: "A claims officer is reviewing your report.",
  info_requested: "We need a little more information from you.",
  approved: "Your claim has been approved.",
  rejected: "Your claim has been rejected. See the reason below.",
};

export const INCIDENT_LABEL: Record<IncidentType, string> = {
  collision: "Collision",
  windscreen: "Windscreen",
};

export const PRIORITY_REASON: Record<Priority, string> = {
  high: "Car can't be driven",
  normal: "Car can be driven or unknown",
};

export function isClosed(status: Status) {
  return status === "approved" || status === "rejected";
}

/** Format integer sen as "RM 450.00". */
export function formatRM(sen: number) {
  return `RM ${(sen / 100).toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** Parse "450" / "450.5" / "450.00" into integer sen. Returns null if invalid or not positive. */
export function parseRMToSen(input: string): number | null {
  const t = input.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const sen = Math.round(Number(t) * 100);
  return sen > 0 && Number.isSafeInteger(sen) ? sen : null;
}

export function formatDateTime(iso: string) {
  return new Intl.DateTimeFormat("en-MY", {
    timeZone: TZ,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function formatDate(isoDate: string) {
  return new Intl.DateTimeFormat("en-MY", { timeZone: TZ, day: "numeric", month: "short", year: "numeric" }).format(
    new Date(isoDate),
  );
}

/** "3 days" style age from an ISO timestamp. */
export function formatAge(iso: string, now = Date.now()) {
  const mins = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000));
  if (mins < 60) return `${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} h`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? "" : "s"}`;
}

/** ISO timestamp → value for <input type="datetime-local"> in KL time. */
export function isoToKLInput(iso?: string) {
  if (!iso) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

/** <input type="datetime-local"> value (KL wall-clock) → ISO with +08:00 offset. */
export function klInputToIso(value: string) {
  if (!value) return undefined;
  return `${value.length === 16 ? value + ":00" : value}+08:00`;
}

/** Latest info request with no answer, if any. */
export function openRequest(claim: Claim) {
  return claim.requests.find((r) => !r.answer);
}

/** Customer has answered the latest request (officer's turn). */
export function customerReplied(claim: Claim) {
  const last = claim.requests[claim.requests.length - 1];
  return claim.summary.status === "info_requested" && !!last?.answer;
}

/** Final decision reason: detail of the approve/reject event. */
export function decisionEvent(claim: Claim) {
  return [...claim.history].reverse().find((e) => e.toStatus === "approved" || e.toStatus === "rejected");
}

export const FIELD_LABEL: Record<string, string> = {
  policyId: "Car / policy",
  incidentType: "Incident type",
  occurredAt: "When it happened",
  location: "Where",
  description: "What happened",
  driverName: "Driver name",
  driverRelation: "Who was driving",
  permission: "Driver had permission",
  drivable: "Can the car be driven",
};
