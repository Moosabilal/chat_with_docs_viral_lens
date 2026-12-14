import type { AddressInfo } from "node:net";
import { createApp } from "../../src/app.js";
import { loadConfig } from "../../src/config.js";
import type { AppContext } from "../../src/context.js";
import { connectDb, type Database } from "../../src/db.js";
import { HashEmbedder } from "../../src/services/embeddings/hash.js";
import type { LlmClient, LlmRequest, RawAnswer } from "../../src/services/llm/index.js";
import { JobQueue } from "../../src/services/queue.js";
import { createFakeDatabase } from "./fakeMongo.js";

export type LlmScript = (req: LlmRequest) => RawAnswer | Promise<RawAnswer>;

export class ScriptedLlm implements LlmClient {
  calls: LlmRequest[] = [];
  script: LlmScript = () => ({ answerable: false, answer: "", citations: [] });
  async answer(req: LlmRequest): Promise<RawAnswer> {
    this.calls.push(req);
    return this.script(req);
  }
}

export interface Harness {
  ctx: AppContext;
  llm: ScriptedLlm;
  base: string;
  usingRealMongo: boolean;
  close(): Promise<void>;
}

export async function startHarness(): Promise<Harness> {
  const realUri = process.env.TEST_MONGODB_URI;
  const config = loadConfig({
    NODE_ENV: "test",
    MONGODB_URI: realUri ?? "unused",
    MONGODB_DB: `viral_lens_test_${Date.now()}`,
    ANTHROPIC_API_KEY: "test-key",
    EMBEDDINGS_PROVIDER: "hash",
    FRONTEND_ORIGIN: "http://localhost:3000",
    MIN_COSINE: "0.9", // hash embeddings are not semantic; rely on the keyword-coverage gate in tests
  });
  const db: Database = realUri ? await connectDb(config.MONGODB_URI, config.MONGODB_DB) : createFakeDatabase();
  const llm = new ScriptedLlm();
  const ctx: AppContext = { config, db, embedder: new HashEmbedder(), llm, queue: new JobQueue(2) };
  const server = createApp(ctx).listen(0);
  await new Promise((r) => server.once("listening", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    ctx, llm, base, usingRealMongo: !!realUri,
    async close() {
      server.close();
      if (realUri) { await db.db.dropDatabase(); await db.close(); }
    },
  };
}

/** A tiny cookie-aware client acting as one browser. */
export class Client {
  cookie = "";
  constructor(private readonly base: string) {}

  async req(method: string, path: string, opts: { json?: unknown; form?: FormData; headers?: Record<string, string> } = {}) {
    const headers: Record<string, string> = { ...(opts.headers ?? {}) };
    if (this.cookie) headers.cookie = this.cookie;
    let body: string | FormData | undefined;
    if (opts.json !== undefined) { headers["content-type"] = "application/json"; body = JSON.stringify(opts.json); }
    if (opts.form) body = opts.form;
    const res = await fetch(this.base + path, { method, headers, body });
    const set = res.headers.get("set-cookie");
    if (set) this.cookie = set.split(";")[0]!.endsWith("=") ? "" : set.split(";")[0]!;
    const text = await res.text();
    let json: any = null;
    try { json = JSON.parse(text); } catch { /* not json */ }
    return { status: res.status, json, text, headers: res.headers };
  }

  signup(name: string, email: string, password = "correct horse battery") {
    return this.req("POST", "/api/auth/signup", { json: { name, email, password } });
  }

  upload(filename: string, data: Buffer, extra: Record<string, string> = {}) {
    const form = new FormData();
    form.set("file", new Blob([new Uint8Array(data)]), filename);
    for (const [k, v] of Object.entries(extra)) form.set(k, v);
    return this.req("POST", "/api/documents", { form });
  }

  ask(question: string, history: unknown[] = []) {
    return this.req("POST", "/api/chat", { json: { question, history } });
  }
}
