// Dev-only: runs the real Express app on :4000 with an in-memory database and a scripted
// "model" that quotes the top source, so the web app can be exercised without any secrets.
import { createApp } from "../../src/app.js";
import { loadConfig } from "../../src/config.js";
import { HashEmbedder } from "../../src/services/embeddings/hash.js";
import { JobQueue } from "../../src/services/queue.js";
import { createFakeDatabase } from "./fakeMongo.js";
import { ScriptedLlm } from "./harness.js";

const config = loadConfig({
  NODE_ENV: "test", MONGODB_URI: "unused", MONGODB_DB: "smoke", ANTHROPIC_API_KEY: "x",
  EMBEDDINGS_PROVIDER: "hash", FRONTEND_ORIGIN: "http://localhost:3000", MIN_COSINE: "0.9", PORT: "4000",
});
const llm = new ScriptedLlm();
llm.script = (req) => {
  const s = req.sources[0]!;
  const quote = (s.text.split(/[.\n]/).find((x) => x.trim().length > 20) ?? s.text).trim().slice(0, 80).replace(/\s+\S*$/, "");
  return { answerable: true, answer: `The document states ${quote.replace(/\d/g, "")} [${s.n}]`, citations: [{ n: s.n, quote }] };
};
createApp({ config, db: createFakeDatabase(), embedder: new HashEmbedder(), llm, queue: new JobQueue(2) }).listen(4000, () => console.log("smoke api on :4000"));
