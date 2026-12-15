import { requireActor } from "@/lib/server/auth";
import { listGarages } from "@/lib/server/claims";
import { handle, json } from "@/lib/server/http";

export const GET = handle(async (request: Request) => {
  requireActor(request, ["officer"]);
  return json(listGarages());
});
