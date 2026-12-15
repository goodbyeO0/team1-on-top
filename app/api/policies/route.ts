import { requireActor } from "@/lib/server/auth";
import { handle, json } from "@/lib/server/http";
import { listOwnPolicies } from "@/lib/server/policies";

export const GET = handle(async (request: Request) => {
  const actor = requireActor(request, ["customer"]);
  return json(listOwnPolicies(actor.id));
});
