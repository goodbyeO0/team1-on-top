import { requireActor } from "@/lib/server/auth";
import { ChatInputSchema, runChat } from "@/lib/server/chat";
import { isSubmitted, ownDraftRow, rowFields } from "@/lib/server/drafts";
import { apiError, checkOrigin, handle, HttpError, json, parseBody } from "@/lib/server/http";
import { listOwnPolicies } from "@/lib/server/policies";

export const POST = handle(async (request: Request) => {
  checkOrigin(request);
  const actor = requireActor(request, ["customer"]);
  const input = await parseBody(request, ChatInputSchema);

  const draft = input.draftId ? ownDraftRow(actor.id, input.draftId) : null;
  if (draft && isSubmitted(draft.id)) {
    throw new HttpError(apiError(409, "CONFLICT", "This report has already been submitted."));
  }

  const policies = listOwnPolicies(actor.id);
  const result = await runChat(actor, policies, draft ? rowFields(draft) : {}, input);
  return json(result);
});
