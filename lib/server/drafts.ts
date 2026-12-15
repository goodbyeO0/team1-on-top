// Server-only: editable reports (drafts) and their photos, scoped to the owner.
import crypto from "node:crypto";
import { z } from "zod";
import type { Draft, Fields } from "@/lib/types";
import { db } from "./db";
import { apiError, errors, HttpError } from "./http";
import { getOwnPolicy } from "./policies";
import { coverageHint, missingFields } from "./rules";
import { now } from "./auth";

export const newId = (prefix: string) => `${prefix}-${crypto.randomBytes(5).toString("hex").toUpperCase()}`;

const text = (max: number) => z.string().trim().min(1).max(max);

/** Contract `Fields`: strict, every property optional, whitespace-only strings rejected. */
export const FieldsSchema = z.strictObject({
  policyId: text(80).optional(),
  incidentType: z.enum(["collision", "windscreen"]).optional(),
  occurredAt: z.iso
    .datetime({ offset: true })
    .transform((s) => new Date(s).toISOString())
    .optional(),
  location: text(160).optional(),
  description: text(2000).optional(),
  driverName: text(160).optional(),
  driverRelation: z.enum(["holder", "other"]).optional(),
  permission: z.enum(["yes", "no", "unknown"]).optional(),
  drivable: z.enum(["yes", "no", "unknown"]).optional(),
});

export const DraftPatchSchema = z.strictObject({
  version: z.number().int().min(1),
  fields: FieldsSchema,
});

interface DraftRow {
  id: string;
  owner_id: string;
  version: number;
  policy_id: string | null;
  incident_type: Fields["incidentType"] | null;
  occurred_at: string | null;
  location: string | null;
  description: string | null;
  driver_name: string | null;
  driver_relation: Fields["driverRelation"] | null;
  permission: Fields["permission"] | null;
  drivable: Fields["drivable"] | null;
}

const COLUMNS: Record<keyof Fields, keyof DraftRow> = {
  policyId: "policy_id",
  incidentType: "incident_type",
  occurredAt: "occurred_at",
  location: "location",
  description: "description",
  driverName: "driver_name",
  driverRelation: "driver_relation",
  permission: "permission",
  drivable: "drivable",
};

/** Row → contract Fields, omitting absent values. */
export function rowFields(row: DraftRow): Fields {
  const f: Record<string, string> = {};
  for (const [key, col] of Object.entries(COLUMNS)) {
    const v = row[col];
    if (v !== null && v !== undefined) f[key] = String(v);
  }
  return f as Fields;
}

export function loadDraftRow(draftId: string): DraftRow | undefined {
  return db().prepare("SELECT * FROM drafts WHERE id = ?").get(draftId) as DraftRow | undefined;
}

/** The owner's draft, or 404 for missing and foreign IDs alike. */
export function ownDraftRow(ownerId: string, draftId: string): DraftRow {
  const row = loadDraftRow(draftId);
  if (!row || row.owner_id !== ownerId) throw new HttpError(errors.notFound());
  return row;
}

export function photoIdsFor(draftId: string): string[] {
  return (db().prepare("SELECT id FROM photos WHERE draft_id = ? ORDER BY rowid").all(draftId) as { id: string }[]).map(
    (r) => r.id,
  );
}

export function isSubmitted(draftId: string): boolean {
  return !!db().prepare("SELECT 1 FROM claims WHERE draft_id = ?").get(draftId);
}

export function toDraft(row: DraftRow): Draft {
  const fields = rowFields(row);
  const policy = fields.policyId ? getOwnPolicy(row.owner_id, fields.policyId) : null;
  return {
    id: row.id,
    version: row.version,
    fields,
    photoIds: photoIdsFor(row.id),
    missing: missingFields(fields),
    hint: coverageHint(fields, policy),
  };
}

function assertOwnPolicy(ownerId: string, policyId?: string) {
  if (policyId && !getOwnPolicy(ownerId, policyId)) throw new HttpError(errors.notFound());
}

export function createDraft(ownerId: string, fields: Fields): Draft {
  assertOwnPolicy(ownerId, fields.policyId);
  const id = newId("D");
  const conn = db();
  conn
    .prepare(
      `INSERT INTO drafts (id, owner_id, version, policy_id, incident_type, occurred_at, location, description,
         driver_name, driver_relation, permission, drivable, created_at)
       VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      id,
      ownerId,
      fields.policyId ?? null,
      fields.incidentType ?? null,
      fields.occurredAt ?? null,
      fields.location ?? null,
      fields.description ?? null,
      fields.driverName ?? null,
      fields.driverRelation ?? null,
      fields.permission ?? null,
      fields.drivable ?? null,
      now().toISOString(),
    );
  return toDraft(loadDraftRow(id)!);
}

const STALE_DRAFT = () =>
  apiError(409, "STALE_VERSION", "This report changed in another tab. Refresh to see the latest version.");
const LOCKED = () => apiError(409, "CONFLICT", "This report has already been submitted.");

/** Lock check + version check for any draft write. Call inside a transaction. */
function editableRow(ownerId: string, draftId: string, version: number): DraftRow {
  const row = ownDraftRow(ownerId, draftId);
  if (isSubmitted(draftId)) throw new HttpError(LOCKED());
  if (row.version !== version) throw new HttpError(STALE_DRAFT());
  return row;
}

export function patchDraft(ownerId: string, draftId: string, version: number, fields: Fields): Draft {
  const keys = Object.keys(fields) as (keyof Fields)[];
  if (!keys.length) throw new HttpError(errors.badInput(["fields"]));
  const conn = db();
  return conn.transaction(() => {
    editableRow(ownerId, draftId, version);
    assertOwnPolicy(ownerId, fields.policyId);
    const sets = keys.map((k) => `${COLUMNS[k]} = ?`).join(", ");
    conn
      .prepare(`UPDATE drafts SET ${sets}, version = version + 1 WHERE id = ? AND version = ?`)
      .run(...keys.map((k) => fields[k] ?? null), draftId, version);
    return toDraft(loadDraftRow(draftId)!);
  }).immediate();
}

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

/** Detect JPEG/PNG by content signature, not by the declared type. */
export function sniffImage(bytes: Uint8Array): "image/jpeg" | "image/png" | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length >= 8 && png.every((b, i) => bytes[i] === b)) return "image/png";
  return null;
}

export function addPhoto(ownerId: string, draftId: string, version: number, file: File, bytes: Buffer): Draft {
  const conn = db();
  return conn.transaction(() => {
    editableRow(ownerId, draftId, version);
    if (file.size > MAX_PHOTO_BYTES || bytes.length > MAX_PHOTO_BYTES)
      throw new HttpError(apiError(413, "FILE_TOO_LARGE", "Photos must be 5 MB or smaller.", ["file"]));
    const sniffed = sniffImage(bytes);
    const declared = file.type === "image/jpg" ? "image/jpeg" : file.type;
    if (!sniffed || (declared && declared !== sniffed))
      throw new HttpError(apiError(415, "UNSUPPORTED_FILE", "Use a JPEG or PNG photo.", ["file"]));
    conn.prepare("INSERT INTO photos (id, draft_id, media_type, bytes) VALUES (?, ?, ?, ?)").run(newId("PH"), draftId, sniffed, bytes);
    conn.prepare("UPDATE drafts SET version = version + 1 WHERE id = ?").run(draftId);
    return toDraft(loadDraftRow(draftId)!);
  }).immediate();
}

/** Photo bytes for its owner, or for an officer once the draft is a submitted claim. */
export function readPhoto(actor: { id: string; role: string }, photoId: string): { mediaType: string; bytes: Buffer } {
  const row = db()
    .prepare(
      `SELECT p.media_type, p.bytes, d.owner_id, c.id AS claim_id
       FROM photos p JOIN drafts d ON d.id = p.draft_id LEFT JOIN claims c ON c.draft_id = d.id
       WHERE p.id = ?`,
    )
    .get(photoId) as { media_type: string; bytes: Buffer; owner_id: string; claim_id: string | null } | undefined;
  const allowed =
    row && ((actor.role === "customer" && row.owner_id === actor.id) || (actor.role === "officer" && row.claim_id));
  if (!allowed) throw new HttpError(errors.notFound());
  return { mediaType: row.media_type, bytes: row.bytes };
}
