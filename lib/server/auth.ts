// Server-only: credentials, sessions and the authenticated actor.
import crypto from "node:crypto";
import type { NextResponse } from "next/server";
import type { Actor, Role } from "@/lib/types";
import { db } from "./db";
import { errors, HttpError } from "./http";

export const SESSION_COOKIE = "claims_session";
export const SESSION_SECONDS = 2 * 60 * 60;

// Scrypt settings from backend/README-BACKEND.md; the seeded hashes use them.
const SCRYPT = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 } as const;
const KEY_LEN = 64;

/** Current time; CLAIMS_NOW (ISO) pins the clock for acceptance tests. */
export function now(): Date {
  return process.env.CLAIMS_NOW ? new Date(process.env.CLAIMS_NOW) : new Date();
}

function scrypt(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    crypto.scrypt(password, salt, KEY_LEN, SCRYPT, (err, key) => (err ? reject(err) : resolve(key))),
  );
}

export async function hashPassword(password: string): Promise<{ saltHex: string; hashHex: string }> {
  const salt = crypto.randomBytes(16);
  return { saltHex: salt.toString("hex"), hashHex: (await scrypt(password, salt)).toString("hex") };
}

// Used for unknown usernames so both failure paths take similar time.
const DUMMY_SALT = crypto.randomBytes(16);

/** Returns the actor for valid credentials, otherwise null. */
export async function verifyCredentials(username: string, password: string): Promise<Actor | null> {
  const row = db()
    .prepare(
      `SELECT a.id, a.role, a.label, c.salt_hex, c.hash_hex
       FROM credentials c JOIN actors a ON a.id = c.actor_id WHERE c.username = ?`,
    )
    .get(username.toLowerCase()) as (Actor & { salt_hex: string; hash_hex: string }) | undefined;

  if (!row) {
    await scrypt(password, DUMMY_SALT);
    return null;
  }
  const expected = Buffer.from(row.hash_hex, "hex");
  const actual = await scrypt(password, Buffer.from(row.salt_hex, "hex"));
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) return null;
  return { id: row.id, role: row.role, label: row.label };
}

const sha256 = (token: string) => crypto.createHash("sha256").update(token).digest("hex");

/** Insert a session row and return the raw token. Call inside the caller's transaction when needed. */
export function createSession(actorId: string): string {
  const token = crypto.randomBytes(32).toString("base64url");
  const expires = new Date(now().getTime() + SESSION_SECONDS * 1000).toISOString();
  db().prepare("INSERT INTO sessions (token_sha256, actor_id, expires_at) VALUES (?, ?, ?)").run(sha256(token), actorId, expires);
  return token;
}

export function deleteSession(token: string): void {
  db().prepare("DELETE FROM sessions WHERE token_sha256 = ?").run(sha256(token));
}

export function setSessionCookie(res: NextResponse, token: string): NextResponse {
  res.cookies.set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "strict", path: "/", maxAge: SESSION_SECONDS });
  return res;
}

export function clearSessionCookie(res: NextResponse): NextResponse {
  res.cookies.set(SESSION_COOKIE, "", { httpOnly: true, sameSite: "strict", path: "/", maxAge: 0 });
  return res;
}

function readToken(request: Request): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === SESSION_COOKIE) return rest.join("=") || null;
  }
  return null;
}

/** Resolve the actor from the session cookie; null if missing, unknown or expired. */
export function sessionActor(request: Request): { actor: Actor; token: string } | null {
  const token = readToken(request);
  if (!token) return null;
  const row = db()
    .prepare(
      `SELECT a.id, a.role, a.label, s.expires_at FROM sessions s JOIN actors a ON a.id = s.actor_id
       WHERE s.token_sha256 = ?`,
    )
    .get(sha256(token)) as (Actor & { expires_at: string }) | undefined;
  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= now().getTime()) {
    deleteSession(token);
    return null;
  }
  return { actor: { id: row.id, role: row.role, label: row.label }, token };
}

/** Require a signed-in actor, optionally with one of the given roles (401 / 403 otherwise). */
export function requireActor(request: Request, roles?: Role[]): Actor {
  const s = sessionActor(request);
  if (!s) throw new HttpError(errors.unauthenticated());
  if (roles && !roles.includes(s.actor.role)) throw new HttpError(errors.forbidden());
  return s.actor;
}
