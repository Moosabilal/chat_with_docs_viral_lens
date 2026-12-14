import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import type { AppContext } from "./context.js";
import { connectDb } from "./db.js";
import { recoverOnStartup } from "./services/documents.js";
import { createEmbedder } from "./services/embeddings/index.js";
import { createLlm } from "./services/llm/index.js";
import { JobQueue } from "./services/queue.js";

async function main() {
  const config = loadConfig();
  console.log("Connecting to MongoDB…");
  const db = await connectDb(config.MONGODB_URI, config.MONGODB_DB);

  console.log(`Loading embeddings (${config.EMBEDDINGS_PROVIDER})…`);
  const embedder = await createEmbedder(config);
  await embedder.warmup?.();

  const ctx: AppContext = { config, db, embedder, llm: await createLlm(config), queue: new JobQueue(2) };
  const recovered = await recoverOnStartup(ctx);
  if (recovered.failed || recovered.purged || recovered.orphans) console.log("Startup recovery:", recovered);

  const server = createApp(ctx).listen(config.PORT, () => console.log(`ViralLens API listening on http://localhost:${config.PORT}`));

  const shutdown = async (signal: string) => {
    console.log(`${signal}: shutting down`);
    server.close();
    await Promise.race([ctx.queue.idle(), new Promise((r) => setTimeout(r, 10_000))]);
    await db.close();
    process.exit(0);
  };
  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
