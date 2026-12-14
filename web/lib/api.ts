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

async function call<T>(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const isForm = typeof FormData !== "undefined" && body instanceof FormData;
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      credentials: "same-origin",
      cache: "no-store",
      signal,
      headers: body !== undefined && !isForm ? { "content-type": "application/json" } : undefined,
      body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new ApiError(0, "network", "Can't reach the server. It may still be waking up (~50s after inactivity)—please try again.");
  }
  let json: any = null;
  try {
    json = await res.json();
  } catch {
    /* empty or non-JSON body */
  }
  if (!res.ok) {
    const waking = res.status === 502 || res.status === 503 || res.status === 504;
    const fallback = waking
      ? "The server is waking up (this takes ~50 seconds after 15 minutes of inactivity). Please try again shortly."
      : res.status >= 500
        ? "The server is unavailable right now. Please try again shortly."
        : "Something went wrong.";
    throw new ApiError(res.status, json?.error?.code ?? "error", json?.error?.message ?? fallback);
  }
  return json as T;
}

export const health = (signal?: AbortSignal) => call<{ ok: boolean }>("GET", "/api/health", undefined, signal);

/** Polls /api/health until the backend responds 200 (useful when Render wakes from sleep in ~50s). */
export async function waitForServer({
  signal,
  maxWaitMs = 95_000,
  intervalMs = 3_000,
}: {
  signal?: AbortSignal;
  maxWaitMs?: number;
  intervalMs?: number;
} = {}): Promise<boolean> {
  const deadline = Date.now() + maxWaitMs;
  while (Date.now() < deadline) {
    if (signal?.aborted) return false;
    try {
      const res = await health(signal);
      if (res.ok) return true;
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return false;
    }
    if (Date.now() + intervalMs >= deadline) break;
    await new Promise<void>((resolve) => {
      const t = setTimeout(resolve, intervalMs);
      signal?.addEventListener("abort", () => { clearTimeout(t); resolve(); }, { once: true });
    });
  }
  return false;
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
