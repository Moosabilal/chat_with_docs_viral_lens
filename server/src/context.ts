import type { Config } from "./config.js";
import type { Database } from "./db.js";
import type { Embedder } from "./services/embeddings/index.js";
import type { LlmClient } from "./services/llm/index.js";
import type { JobQueue } from "./services/queue.js";

export interface AppContext {
  config: Config;
  db: Database;
  embedder: Embedder;
  llm: LlmClient;
  queue: JobQueue;
}
