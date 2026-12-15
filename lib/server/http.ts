// Server-only: shared HTTP helpers for route handlers.
import { unstable_rethrow } from "next/navigation";
import { NextResponse } from "next/server";
import type { z } from "zod";
import type { ApiErrorBody } from "@/lib/types";

const NO_STORE = { "Cache-Control": "private, no-store" };

export function json<T>(data: T, status = 200): NextResponse {
  return NextResponse.json(data, { status, headers: NO_STORE });
}

export function apiError(
  status: number,
  code: ApiErrorBody["code"],
  message: string,
  fields?: string[],
): NextResponse {
  const body: ApiErrorBody = fields?.length ? { code, message, fields } : { code, message };
  return NextResponse.json(body, { status, headers: NO_STORE });
}

export const errors = {
  badInput: (fields?: string[]) => apiError(400, "BAD_INPUT", "Some details are missing or invalid.", fields),
  unauthenticated: () => apiError(401, "UNAUTHENTICATED", "Please sign in to continue."),
  forbidden: () => apiError(403, "ROLE_FORBIDDEN", "You don't have access to this."),
  notFound: () => apiError(404, "NOT_FOUND", "We couldn't find that."),
};

/** Thrown inside a handler to return an error response. */
export class HttpError extends Error {
  constructor(public response: NextResponse) {
    super("HttpError");
  }
}

/** Parse a JSON body against a strict schema; unknown properties or bad JSON yield 400. */
export async function parseBody<S extends z.ZodType>(request: Request, schema: S): Promise<z.infer<S>> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw new HttpError(errors.badInput());
  }
  const result = schema.safeParse(raw);
  if (!result.success) {
    const fields = [
      ...new Set(
        result.error.issues.map((i) =>
          String(i.path[0] ?? (i.code === "unrecognized_keys" ? i.keys[0] : undefined) ?? "body"),
        ),
      ),
    ];
    throw new HttpError(errors.badInput(fields));
  }
  return result.data;
}

/** Writes must come from this app's own origin (loopback). */
export function checkOrigin(request: Request): void {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host || origin !== `${new URL(request.url).protocol}//${host}`) {
    throw new HttpError(apiError(403, "ROLE_FORBIDDEN", "This request is not allowed from here."));
  }
}

/** Wrap a handler so thrown HttpErrors become responses and anything else a generic 500. */
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (err) {
      if (err instanceof HttpError) return err.response;
      unstable_rethrow(err); // let Next.js internals (e.g. prerender bail-out) through
      console.error(err);
      return apiError(500, "BAD_INPUT", "Something went wrong. Please try again.");
    }
  };
}
