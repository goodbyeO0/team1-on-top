// Types mirrored from motor-claims-planning/api/openapi.yaml (components/schemas).
// If this file and openapi.yaml disagree, openapi.yaml wins.

export type IncidentType = "collision" | "windscreen";
export type Status = "submitted" | "in_review" | "info_requested" | "approved" | "rejected";
export type Priority = "high" | "normal";
export type Role = "customer" | "garage" | "officer";
export type YesNoUnknown = "yes" | "no" | "unknown";

export interface Actor {
  id: string;
  role: Role;
  label: string;
}

export interface Policy {
  id: string;
  vehicle: string;
  validFrom: string; // date
  validThrough: string; // date
  collision: boolean;
  glass: boolean;
  driverRule: "permitted" | "holder_only";
}

export interface Fields {
  policyId?: string;
  incidentType?: IncidentType;
  occurredAt?: string; // ISO date-time with offset
  location?: string;
  description?: string;
  driverName?: string;
  driverRelation?: "holder" | "other";
  permission?: YesNoUnknown;
  drivable?: YesNoUnknown;
}

export interface Hint {
  result: "possible" | "unlisted" | "review";
  explanation: string;
  ruleIds: string[];
  missing: string[];
}

export interface Draft {
  id: string;
  version: number;
  fields: Fields;
  photoIds: string[];
  missing: string[];
  hint: Hint;
}

export interface ClaimEvent {
  seq: number;
  kind: string;
  actorLabel: string;
  at: string;
  detail: string;
  fromStatus?: Status;
  toStatus?: Status;
}

export interface InfoRequest {
  id: string;
  question: string;
  answer?: string;
}

export interface Estimate {
  amountSen: number;
  note: string;
}

export interface Summary {
  id: string;
  status: Status;
  version: number;
  submittedAt: string;
  priority: Priority;
  vehicle: string;
  incidentType: IncidentType;
  officerId?: string;
}

export interface Claim {
  summary: Summary;
  report: Fields;
  claimant: string;
  history: ClaimEvent[];
  requests: InfoRequest[];
  photoIds: string[];
  garageId?: string;
  estimate?: Estimate;
}

export interface Job {
  claimId: string;
  vehicle: string;
  incidentType: IncidentType;
  damageDescription: string;
  version: number;
  estimate?: Estimate;
}

export type ErrorCode =
  | "BAD_INPUT"
  | "UNAUTHENTICATED"
  | "ROLE_FORBIDDEN"
  | "NOT_FOUND"
  | "STALE_VERSION"
  | "INVALID_TRANSITION"
  | "INCOMPLETE_REPORT"
  | "FILE_TOO_LARGE"
  | "UNSUPPORTED_FILE"
  | "AI_UNAVAILABLE"
  | "CONFLICT";

export interface ApiErrorBody {
  code: ErrorCode;
  message: string;
  fields?: string[];
}

export interface Turn {
  role: "user" | "assistant";
  text: string;
}

export interface ChatResult {
  reply: string;
  action: "ask" | "open_report" | "offer_draft" | "review_report";
  proposedFields: Fields;
  hint: Hint;
}
