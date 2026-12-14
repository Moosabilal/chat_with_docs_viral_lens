// The only file the UI uses to talk to the backend. Requests go to /api/*, which Next.js proxies to the Express
// server (see next.config.mjs), so the session cookie is first-party and never needs CORS.

import type { Answer, Doc, User } from "./types";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const isForm = typeof FormData !== "undefined" && body instanceof FormData;
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      credentials: "same-origin",
      headers: body !== undefined && !isForm ? { "content-type": "application/json" } : undefined,
      body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "network", "Can't reach the server. Check your connection and try again.");
  }
  let json: any = null;
  try {
    json = await res.json();
  } catch {
    /* empty or non-JSON body */
  }
  if (!res.ok) {
    const fallback = res.status >= 500 ? "The server is unavailable right now. Please try again shortly." : "Something went wrong.";
    throw new ApiError(res.status, json?.error?.code ?? "error", json?.error?.message ?? fallback);
  }
  return json as T;
}

export const signup = (name: string, email: string, password: string) =>
  call<{ user: User }>("POST", "/api/auth/signup", { name, email, password }).then((r) => r.user);
export const login = (email: string, password: string) =>
  call<{ user: User }>("POST", "/api/auth/login", { email, password }).then((r) => r.user);
export const logout = () => call<{ ok: true }>("POST", "/api/auth/logout");
export const me = () => call<{ user: User }>("GET", "/api/auth/me").then((r) => r.user);

export const listDocuments = () => call<{ documents: Doc[] }>("GET", "/api/documents").then((r) => r.documents);

export type UploadResult = { document: Doc; replaces?: { id: string; version: number }; duplicate: boolean };

/** Uploading a file with the same name as an existing one creates a new version of it. Pass `replaces` to be explicit. */
export function uploadDocument(file: File, replaces?: string) {
  const form = new FormData();
  form.set("file", file);
  if (replaces) form.set("replaces", replaces);
  return call<UploadResult>("POST", "/api/documents", form);
}

/** Deleting the current version removes every version of that document; the server returns every id it erased. */
export const deleteDocument = (id: string) =>
  call<{ deletedIds: string[] }>("DELETE", `/api/documents/${id}`).then((r) => r.deletedIds);

export const fileUrl = (id: string) => `/api/documents/${id}/file`;

export const askQuestion = (question: string, history: { role: "user" | "assistant"; content: string }[]) =>
  call<Answer>("POST", "/api/chat", { question, history });
