import { requireActor } from "@/lib/server/auth";
import { addPhoto, ownDraftRow } from "@/lib/server/drafts";
import { checkOrigin, errors, handle, HttpError, json } from "@/lib/server/http";

export const POST = handle(async (request: Request, ctx: RouteContext<"/api/drafts/[draftId]/photos">) => {
  checkOrigin(request);
  const actor = requireActor(request, ["customer"]);
  const { draftId } = await ctx.params;
  ownDraftRow(actor.id, draftId); // 404 before reading the upload

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    throw new HttpError(errors.badInput(["file"]));
  }
  const file = form.get("file");
  const version = Number(form.get("version"));
  if (!(file instanceof File) || !Number.isInteger(version) || version < 1)
    throw new HttpError(errors.badInput([!(file instanceof File) ? "file" : "version"]));

  const bytes = Buffer.from(await file.arrayBuffer());
  return json(addPhoto(actor.id, draftId, version, file, bytes), 201);
});
