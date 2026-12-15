import { z } from "zod";
import { createSession, setSessionCookie, verifyCredentials } from "@/lib/server/auth";
import { apiError, checkOrigin, handle, json, parseBody } from "@/lib/server/http";

// Strict: a supplied role is rejected with 400 before credentials are checked.
const Login = z.strictObject({
  username: z.string().min(1).max(80),
  password: z.string().min(1).max(128),
});

export const POST = handle(async (request: Request) => {
  checkOrigin(request);
  const { username, password } = await parseBody(request, Login);
  const actor = await verifyCredentials(username, password);
  if (!actor) return apiError(401, "UNAUTHENTICATED", "Incorrect username or password.");
  return setSessionCookie(json(actor), createSession(actor.id));
});
