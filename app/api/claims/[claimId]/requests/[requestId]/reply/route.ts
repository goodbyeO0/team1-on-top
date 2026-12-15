import { requireActor } from "@/lib/server/auth";
import { replyToRequest } from "@/lib/server/claims";
import { checkOrigin, handle, json, parseBody } from "@/lib/server/http";
import { AnswerSchema } from "@/lib/server/schemas";

export const POST = handle(
  async (request: Request, ctx: RouteContext<"/api/claims/[claimId]/requests/[requestId]/reply">) => {
    checkOrigin(request);
    const actor = requireActor(request, ["customer"]);
    const { claimId, requestId } = await ctx.params;
    const { version, answer } = await parseBody(request, AnswerSchema);
    return json(replyToRequest(actor, claimId, requestId, version, answer));
  },
);
