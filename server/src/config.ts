import "dotenv/config";
import { z } from "zod";

const bool = z
  .enum(["true", "false", "1", "0"])
  .transform((v) => v === "true" || v === "1");

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().default(4000),
  MONGODB_URI: z.string().min(1, "is required"),
  MONGODB_DB: z.string().min(1).default("viral_lens"),
  FRONTEND_ORIGIN: z.string().min(1).default("http://localhost:3000"),
  COOKIE_SECURE: bool.default(false),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  SESSION_DAYS: z.coerce.number().int().min(1).default(14),

  LLM_PROVIDER: z.enum(["gemini", "anthropic"]).optional(),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().min(1).default("gemini-3.8-flash"),
  ANTHROPIC_API_KEY: z.string().optional(),
  ANTHROPIC_MODEL: z.string().min(1).default("claude-sonnet-5-5"),

  EMBEDDINGS_PROVIDER: z.enum(["local", "openai", "hash"]).default("local"),
  EMBEDDING_MODEL: z.string().optional(),
  OPENAI_API_KEY: z.string().optional(),
  OPENAI_BASE_URL: z.string().default("https://api.openai.com/v1"),

  MAX_UPLOAD_MB: z.coerce.number().positive().default(25),
  MAX_DOCS_PER_USER: z.coerce.number().int().positive().default(50),
  MAX_PAGES_PER_DOC: z.coerce.number().int().positive().default(600),
  MIN_COSINE: z.coerce.number().min(0).max(1).default(0.3),
  TOP_K: z.coerce.number().int().min(1).max(20).default(8),
});

export type LlmProvider = "gemini" | "anthropic";
export type Config = Omit<z.infer<typeof schema>, "LLM_PROVIDER"> & {
  LLM_PROVIDER: LlmProvider;
  frontendOrigins: string[];
};

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  - ${i.path.join(".") || "(root)"}: ${i.message}`);
    throw new Error(`Invalid environment. Fill in server/.env (see .env.example):\n${lines.join("\n")}`);
  }
  const c = parsed.data;
  const geminiKey = c.GEMINI_API_KEY?.trim() || undefined;
  const anthropicKey = c.ANTHROPIC_API_KEY?.trim() || undefined;
  const provider: LlmProvider | undefined =
    c.LLM_PROVIDER ?? (geminiKey ? "gemini" : anthropicKey ? "anthropic" : undefined);

  if (!provider) {
    throw new Error(
      "Invalid environment. Fill in server/.env (see .env.example):\n  - Set GEMINI_API_KEY (or ANTHROPIC_API_KEY) for answer generation",
    );
  }
  if (provider === "gemini" && !geminiKey) {
    throw new Error("Invalid environment: LLM_PROVIDER=gemini requires GEMINI_API_KEY");
  }
  if (provider === "anthropic" && !anthropicKey) {
    throw new Error("Invalid environment: LLM_PROVIDER=anthropic requires ANTHROPIC_API_KEY");
  }
  if (c.EMBEDDINGS_PROVIDER === "openai" && !c.OPENAI_API_KEY?.trim()) {
    throw new Error("Invalid environment: EMBEDDINGS_PROVIDER=openai requires OPENAI_API_KEY");
  }
  return {
    ...c,
    LLM_PROVIDER: provider,
    GEMINI_API_KEY: geminiKey,
    ANTHROPIC_API_KEY: anthropicKey,
    frontendOrigins: c.FRONTEND_ORIGIN.split(",").map((s) => s.trim().replace(/\/$/, "")).filter(Boolean),
  };
}
