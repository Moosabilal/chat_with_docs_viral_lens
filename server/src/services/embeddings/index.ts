import { Binary } from "mongodb";
import type { Config } from "../../config.js";

export type EmbedKind = "document" | "query";

export interface Embedder {
  /** Identifies the vector space. Vectors from different models are never compared. */
  readonly model: string;
  /** Returns one L2-normalised vector per input. */
  embed(texts: string[], kind: EmbedKind): Promise<Float32Array[]>;
  /** Optional eager initialisation so a bad config fails at boot, not on the first upload. */
  warmup?(): Promise<void>;
}

export function normalize(v: Float32Array): Float32Array {
  let sum = 0;
  for (let i = 0; i < v.length; i++) sum += v[i]! * v[i]!;
  const norm = Math.sqrt(sum) || 1;
  for (let i = 0; i < v.length; i++) v[i] = v[i]! / norm;
  return v;
}

export const toBinary = (v: Float32Array): Binary =>
  new Binary(Buffer.from(v.buffer, v.byteOffset, v.byteLength));

export function fromBinary(b: Binary): Float32Array {
  const buf = b.buffer;
  const len = Math.min(b.position ?? buf.byteLength, buf.byteLength);
  const copy = buf.buffer.slice(buf.byteOffset, buf.byteOffset + len) as ArrayBuffer;
  return new Float32Array(copy);
}

export function dot(a: Float32Array, b: Float32Array): number {
  if (a.length !== b.length) return 0;
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i]! * b[i]!;
  return s;
}

export async function createEmbedder(config: Config): Promise<Embedder> {
  switch (config.EMBEDDINGS_PROVIDER) {
    case "openai": {
      const { OpenAICompatibleEmbedder } = await import("./openai.js");
      return new OpenAICompatibleEmbedder({
        apiKey: config.OPENAI_API_KEY!,
        baseUrl: config.OPENAI_BASE_URL,
        model: config.EMBEDDING_MODEL ?? "text-embedding-3-small",
      });
    }
    case "hash": {
      const { HashEmbedder } = await import("./hash.js");
      return new HashEmbedder();
    }
    default: {
      const { LocalEmbedder } = await import("./local.js");
      return new LocalEmbedder(config.EMBEDDING_MODEL ?? "Xenova/all-MiniLM-L6-v2");
    }
  }
}
