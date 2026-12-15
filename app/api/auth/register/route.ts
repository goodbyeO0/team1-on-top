import crypto from "node:crypto";
import { z } from "zod";
import type { Actor } from "@/lib/types";
import { createSession, hashPassword, setSessionCookie } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { apiError, checkOrigin, handle, json, parseBody } from "@/lib/server/http";

// Strict: role, owner or any other extra field is rejected with 400.
const Register = z.strictObject({
  displayName: z.string().trim().min(1).max(80),
  username: z.string().min(3).max(40).regex(/^[a-zA-Z0-9._-]+$/),
  password: z.string().min(8).max(128),
});

const newId = (prefix: string) => `${prefix}-${crypto.randomBytes(6).toString("hex").toUpperCase()}`;

export const POST = handle(async (request: Request) => {
  checkOrigin(request);
  const input = await parseBody(request, Register);
  const username = input.username.toLowerCase();
  const { saltHex, hashHex } = await hashPassword(input.password);

  const conn = db();
  const actor: Actor = { id: newId("C"), role: "customer", label: input.displayName };
  const policyId = newId("P");

  const register = conn.transaction(() => {
    const product = conn.prepare("SELECT * FROM signup_product WHERE code = 'START-MOTOR'").get() as
      | { valid_from: string; valid_through: string; collision: number; glass: number; driver_rule: string }
      | undefined;
    if (!product) throw new Error("START-MOTOR product missing from seed");
    conn.prepare("INSERT INTO actors (id, role, label) VALUES (?, 'customer', ?)").run(actor.id, actor.label);
    conn
      .prepare("INSERT INTO credentials (actor_id, username, salt_hex, hash_hex) VALUES (?, ?, ?, ?)")
      .run(actor.id, username, saltHex, hashHex);
    conn
      .prepare(
        `INSERT INTO policies (id, owner_id, vehicle, valid_from, valid_through, collision, glass, driver_rule)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(policyId, actor.id, `DEMO-CAR-${policyId}`, product.valid_from, product.valid_through, product.collision, product.glass, product.driver_rule);
    return createSession(actor.id);
  });

  let token: string;
  try {
    token = register();
  } catch (err) {
    if ((err as { code?: string }).code === "SQLITE_CONSTRAINT_UNIQUE") {
      return apiError(409, "CONFLICT", "That username is already taken.", ["username"]);
    }
    throw err;
  }
  return setSessionCookie(json(actor, 201), token);
});
