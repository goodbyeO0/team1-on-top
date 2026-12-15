// Pure rules for status-change notifications (easy to unit-test).
import type { Actor, ClaimEvent, Summary } from "./types";

export type Seen = Record<string, number>; // claimId -> version last seen

/** Claims that are new or whose version went up since the last poll. */
export function changedClaims(prev: Seen, rows: Summary[]) {
  return rows.filter((s) => prev[s.id] === undefined || s.version > prev[s.id]);
}

export function toSeen(rows: Summary[]): Seen {
  return Object.fromEntries(rows.map((s) => [s.id, s.version]));
}

/** True if the event was made by the signed-in user (no need to notify them). */
export function isOwnEvent(e: ClaimEvent, me: Actor) {
  return e.actorLabel === "You" || e.actorLabel === me.label;
}

/** Short message for a toast, from the claim's newest history event. */
export function messageFor(claimId: string, e: ClaimEvent, me: Actor): string {
  const customer = me.role === "customer";
  switch (e.toStatus) {
    case "submitted":
      return customer ? `${claimId}: report received` : `${claimId}: new claim submitted`;
    case "in_review":
      return `${claimId}: ${customer ? "a claims officer is reviewing your claim" : "claim taken for review"}`;
    case "info_requested":
      return `${claimId}: ${customer ? "the claims team asked you a question" : "question sent to customer"}`;
    case "approved":
      return `${claimId}: claim approved`;
    case "rejected":
      return `${claimId}: claim rejected`;
  }
  if (e.kind === "replied") return `${claimId}: customer replied`;
  if (e.kind === "estimate") return `${claimId}: garage estimate added`;
  if (e.kind === "garage_assigned") return `${claimId}: garage assigned`;
  return `${claimId}: ${e.detail}`;
}
