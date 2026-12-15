import { requireActor } from "@/lib/server/auth";
import { createDraft, FieldsSchema } from "@/lib/server/drafts";
import { checkOrigin, handle, json, parseBody } from "@/lib/server/http";

export const POST = handle(async (request: Request) => {
  checkOrigin(request);
  const actor = requireActor(request, ["customer"]);
  const fields = await parseBody(request, FieldsSchema);
  return json(createDraft(actor.id, fields), 201);
});
