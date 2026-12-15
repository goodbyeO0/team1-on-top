import { requireActor } from "@/lib/server/auth";
import { listJobs } from "@/lib/server/claims";
import { handle, json } from "@/lib/server/http";

export const GET = handle(async (request: Request) => json(listJobs(requireActor(request, ["garage"]))));
