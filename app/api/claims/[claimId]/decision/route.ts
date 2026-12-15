import { requireActor } from "@/lib/server/auth";
import { decide } from "@/lib/server/claims";
import { checkOrigin, handle, json, parseBody } from "@/lib/server/http";
import { DecideSchema } from "@/lib/server/schemas";

export const POST = handle(async (request: Request, ctx: RouteContext<"/api/claims/[claimId]/decision">) => {
  checkOrigin(request);
  const actor = requireActor(request, ["officer"]);
  const { claimId } = await ctx.params;
  const { version, outcome, reason } = await parseBody(request, DecideSchema);
  return json(decide(actor, claimId, version, outcome, reason));
});
