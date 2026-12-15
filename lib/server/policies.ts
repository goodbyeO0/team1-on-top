// Server-only: policy lookups scoped to the owner.
import type { Policy } from "@/lib/types";
import { db } from "./db";

interface PolicyRow {
  id: string;
  vehicle: string;
  valid_from: string;
  valid_through: string;
  collision: number;
  glass: number;
  driver_rule: Policy["driverRule"];
}

const toPolicy = (r: PolicyRow): Policy => ({
  id: r.id,
  vehicle: r.vehicle,
  validFrom: r.valid_from,
  validThrough: r.valid_through,
  collision: r.collision === 1,
  glass: r.glass === 1,
  driverRule: r.driver_rule,
});

export function listOwnPolicies(ownerId: string): Policy[] {
  const rows = db().prepare("SELECT * FROM policies WHERE owner_id = ? ORDER BY id").all(ownerId) as PolicyRow[];
  return rows.map(toPolicy);
}

/** A policy only if the given owner holds it; foreign IDs look missing. */
export function getOwnPolicy(ownerId: string, policyId: string): Policy | null {
  const row = db().prepare("SELECT * FROM policies WHERE id = ? AND owner_id = ?").get(policyId, ownerId) as
    | PolicyRow
    | undefined;
  return row ? toPolicy(row) : null;
}
