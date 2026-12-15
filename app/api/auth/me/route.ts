import { requireActor } from "@/lib/server/auth";
import { handle, json } from "@/lib/server/http";

export const GET = handle(async (request: Request) => json(requireActor(request)));
