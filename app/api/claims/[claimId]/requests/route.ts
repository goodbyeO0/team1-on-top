import { requireActor } from "@/lib/server/auth";
import { requestInfo } from "@/lib/server/claims";
import { checkOrigin, handle, json, parseBody } from "@/lib/server/http";
import { QuestionSchema } from "@/lib/server/schemas";

export const POST = handle(async (request: Request, ctx: RouteContext<"/api/claims/[claimId]/requests">) => {
  checkOrigin(request);
  const actor = requireActor(request, ["officer"]);
  const { claimId } = await ctx.params;
  const { version, question } = await parseBody(request, QuestionSchema);
  return json(requestInfo(actor, claimId, version, question));
});
