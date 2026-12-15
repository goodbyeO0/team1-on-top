// Single client for the HTTP contract in motor-claims-planning/api/openapi.yaml.
// Set NEXT_PUBLIC_USE_MOCKS=1 in .env.local to run the UI against the in-browser mock (lib/mock.ts)
// until the backend routes exist. Pages never need to change when switching.

import type {
  Actor,
  ApiErrorBody,
  ChatResult,
  Claim,
  Draft,
  Fields,
  Job,
  Policy,
  Status,
  Summary,
  Turn,
} from "./types";

export const USE_MOCKS = process.env.NEXT_PUBLIC_USE_MOCKS === "1";

export class ApiError extends Error {
  status: number;
  code: ApiErrorBody["code"];
  fields?: string[];
  constructor(status: number, body: ApiErrorBody) {
    super(body.message);
    this.status = status;
    this.code = body.code;
    this.fields = body.fields;
  }
}

type Method = "GET" | "POST" | "PATCH";

async function request<T>(method: Method, path: string, body?: unknown): Promise<T> {
  if (USE_MOCKS) {
    const { mockFetch } = await import("./mock");
    const res = await mockFetch(method, path, body);
    if (res.status >= 400) throw new ApiError(res.status, res.data as ApiErrorBody);
    return res.data as T;
  }

  const isForm = typeof FormData !== "undefined" && body instanceof FormData;
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      credentials: "same-origin",
      cache: "no-store",
      headers: body && !isForm ? { "Content-Type": "application/json" } : undefined,
      body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, { code: "BAD_INPUT", message: "Can't reach the server. Check that the app is running." });
  }

  const text = await res.text();
  let data: unknown = undefined;
  try {
    data = text ? JSON.parse(text) : undefined;
  } catch {
    /* non-JSON body */
  }
  if (!res.ok) {
    const err = (data as ApiErrorBody) ?? { code: "BAD_INPUT", message: "Something went wrong. Please try again." };
    throw new ApiError(res.status, {
      code: err.code ?? "BAD_INPUT",
      message: err.message ?? "Something went wrong. Please try again.",
      fields: err.fields,
    });
  }
  return data as T;
}

export const api = {
  // Auth
  login: (username: string, password: string) => request<Actor>("POST", "/auth/login", { username, password }),
  register: (displayName: string, username: string, password: string) =>
    request<Actor>("POST", "/auth/register", { displayName, username, password }),
  me: () => request<Actor>("GET", "/auth/me"),
  logout: () => request<void>("POST", "/auth/logout"),

  // Customer
  policies: () => request<Policy[]>("GET", "/policies"),
  createDraft: (fields: Fields = {}) => request<Draft>("POST", "/drafts", fields),
  getDraft: (id: string) => request<Draft>("GET", `/drafts/${encodeURIComponent(id)}`),
  patchDraft: (id: string, version: number, fields: Fields) =>
    request<Draft>("PATCH", `/drafts/${encodeURIComponent(id)}`, { version, fields }),
  uploadPhoto: (id: string, version: number, file: File) => {
    const fd = new FormData();
    fd.append("version", String(version));
    fd.append("file", file);
    return request<Draft>("POST", `/drafts/${encodeURIComponent(id)}/photos`, USE_MOCKS ? { version, file } : fd);
  },
  submitClaim: (draftId: string, version: number) =>
    request<Claim>("POST", "/claims", { draftId, version, reviewConfirmed: true }),
  reply: (claimId: string, requestId: string, version: number, answer: string) =>
    request<Claim>(
      "POST",
      `/claims/${encodeURIComponent(claimId)}/requests/${encodeURIComponent(requestId)}/reply`,
      { version, answer },
    ),
  chat: (message: string, mode: "guide" | "prepare", history: Turn[], draftId?: string) =>
    request<ChatResult>("POST", "/chat", { message, mode, history: history.slice(-12), ...(draftId ? { draftId } : {}) }),

  // Customer + officer
  listClaims: (opts: { view?: "open" | "all"; status?: Status } = {}) => {
    const q = new URLSearchParams();
    if (opts.view) q.set("view", opts.view);
    if (opts.status) q.set("status", opts.status);
    const qs = q.toString();
    return request<Summary[]>("GET", `/claims${qs ? `?${qs}` : ""}`);
  },
  getClaim: (id: string) => request<Claim>("GET", `/claims/${encodeURIComponent(id)}`),

  // Officer
  take: (id: string, version: number) => request<Claim>("POST", `/claims/${encodeURIComponent(id)}/take`, { version }),
  requestInfo: (id: string, version: number, question: string) =>
    request<Claim>("POST", `/claims/${encodeURIComponent(id)}/requests`, { version, question }),
  decide: (id: string, version: number, outcome: "approved" | "rejected", reason: string) =>
    request<Claim>("POST", `/claims/${encodeURIComponent(id)}/decision`, { version, outcome, reason }),
  garages: () => request<Actor[]>("GET", "/garages"),
  assignGarage: (id: string, version: number, garageId: string) =>
    request<Claim>("POST", `/claims/${encodeURIComponent(id)}/garage`, { version, garageId }),

  // Garage
  jobs: () => request<Job[]>("GET", "/garage/jobs"),
  writeEstimate: (claimId: string, version: number, amountSen: number, note: string) =>
    request<Job>("POST", `/garage/jobs/${encodeURIComponent(claimId)}/estimate`, { version, amountSen, note }),
};

/** URL for an <img> of an uploaded photo. */
export function photoUrl(photoId: string) {
  if (USE_MOCKS && typeof window !== "undefined") {
    const url = window.localStorage.getItem(`mockphoto:${photoId}`);
    if (url) return url;
  }
  return `/api/photos/${encodeURIComponent(photoId)}`;
}
