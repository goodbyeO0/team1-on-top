import { requireActor } from "@/lib/server/auth";
import { writeEstimate } from "@/lib/server/claims";
import { checkOrigin, handle, json, parseBody } from "@/lib/server/http";
import { EstimateSchema } from "@/lib/server/schemas";

export const POST = handle(async (request: Request, ctx: RouteContext<"/api/garage/jobs/[claimId]/estimate">) => {
  checkOrigin(request);
  const actor = requireActor(request, ["garage"]);
  const { claimId } = await ctx.params;
  const { version, amountSen, note } = await parseBody(request, EstimateSchema);
  return json(writeEstimate(actor, claimId, version, amountSen, note), 201);
});
