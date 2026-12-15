import { requireActor } from "@/lib/server/auth";
import { readPhoto } from "@/lib/server/drafts";
import { handle } from "@/lib/server/http";

export const GET = handle(async (request: Request, ctx: RouteContext<"/api/photos/[photoId]">) => {
  const actor = requireActor(request, ["customer", "officer"]);
  const { photoId } = await ctx.params;
  const { mediaType, bytes } = readPhoto(actor, photoId);
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": mediaType,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
});
