import { requireActor } from "@/lib/server/auth";
import { listClaims, submitClaim } from "@/lib/server/claims";
import { checkOrigin, errors, handle, HttpError, json, parseBody } from "@/lib/server/http";
import { ListQuerySchema, SubmitSchema } from "@/lib/server/schemas";

export const POST = handle(async (request: Request) => {
  checkOrigin(request);
  const actor = requireActor(request, ["customer"]);
  const { draftId, version } = await parseBody(request, SubmitSchema);
  const { claim, created } = submitClaim(actor, draftId, version);
  return json(claim, created ? 201 : 200);
});

export const GET = handle(async (request: Request) => {
  const actor = requireActor(request, ["customer", "officer"]);
  const query = ListQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!query.success) throw new HttpError(errors.badInput(["view", "status"]));
  return json(listClaims(actor, query.data));
});
