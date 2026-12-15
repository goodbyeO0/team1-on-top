import { requireActor } from "@/lib/server/auth";
import { takeClaim } from "@/lib/server/claims";
import { checkOrigin, handle, json, parseBody } from "@/lib/server/http";
import { CommandSchema } from "@/lib/server/schemas";

export const POST = handle(async (request: Request, ctx: RouteContext<"/api/claims/[claimId]/take">) => {
  checkOrigin(request);
  const actor = requireActor(request, ["officer"]);
  const { claimId } = await ctx.params;
  const { version } = await parseBody(request, CommandSchema);
  return json(takeClaim(actor, claimId, version));
});
