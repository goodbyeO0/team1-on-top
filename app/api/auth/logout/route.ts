import { clearSessionCookie, deleteSession, sessionActor } from "@/lib/server/auth";
import { checkOrigin, errors, handle, json } from "@/lib/server/http";

export const POST = handle(async (request: Request) => {
  checkOrigin(request);
  const session = sessionActor(request);
  if (!session) return clearSessionCookie(errors.unauthenticated());
  deleteSession(session.token);
  return clearSessionCookie(json({ signedOut: true }));
});
