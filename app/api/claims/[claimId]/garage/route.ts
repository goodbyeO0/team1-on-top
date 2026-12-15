import { requireActor } from "@/lib/server/auth";
import { assignGarage } from "@/lib/server/claims";
import { checkOrigin, handle, json, parseBody } from "@/lib/server/http";
import { AssignSchema } from "@/lib/server/schemas";

export const POST = handle(async (request: Request, ctx: RouteContext<"/api/claims/[claimId]/garage">) => {
  checkOrigin(request);
  const actor = requireActor(request, ["officer"]);
  const { claimId } = await ctx.params;
  const { version, garageId } = await parseBody(request, AssignSchema);
  return json(assignGarage(actor, claimId, version, garageId));
});
