import { requireActor } from "@/lib/server/auth";
import { DraftPatchSchema, ownDraftRow, patchDraft, toDraft } from "@/lib/server/drafts";
import { checkOrigin, handle, json, parseBody } from "@/lib/server/http";

export const GET = handle(async (request: Request, ctx: RouteContext<"/api/drafts/[draftId]">) => {
  const actor = requireActor(request, ["customer"]);
  const { draftId } = await ctx.params;
  return json(toDraft(ownDraftRow(actor.id, draftId)));
});

export const PATCH = handle(async (request: Request, ctx: RouteContext<"/api/drafts/[draftId]">) => {
  checkOrigin(request);
  const actor = requireActor(request, ["customer"]);
  const { draftId } = await ctx.params;
  const { version, fields } = await parseBody(request, DraftPatchSchema);
  return json(patchDraft(actor.id, draftId, version, fields));
});
