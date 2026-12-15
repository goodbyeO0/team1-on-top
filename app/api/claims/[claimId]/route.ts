import { requireActor } from "@/lib/server/auth";
import { getClaim } from "@/lib/server/claims";
import { handle, json } from "@/lib/server/http";

export const GET = handle(async (request: Request, ctx: RouteContext<"/api/claims/[claimId]">) => {
  const actor = requireActor(request, ["customer", "officer"]);
  const { claimId } = await ctx.params;
  return json(getClaim(actor, claimId));
});
