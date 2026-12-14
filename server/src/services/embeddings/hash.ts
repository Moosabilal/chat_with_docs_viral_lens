import { tokenize } from "../../lib/text.js";
import { normalize, type EmbedKind, type Embedder } from "./index.js";

/**
 * Deterministic feature-hashing embedder. NOT semantic: it only captures shared words.
 * Used by tests and for running the app with zero downloads. Real deployments use "local" or "openai".
 */
export class HashEmbedder implements Embedder {
  readonly model = "hash-256";
  private readonly dim = 256;

  async embed(texts: string[], _kind?: EmbedKind): Promise<Float32Array[]> {
    return texts.map((t) => {
      const v = new Float32Array(this.dim);
      for (const tok of tokenize(t)) {
        let h = 2166136261;
        for (let i = 0; i < tok.length; i++) {
          h ^= tok.charCodeAt(i);
          h = Math.imul(h, 16777619);
        }
        v[(h >>> 0) % this.dim] = v[(h >>> 0) % this.dim]! + ((h >>> 31) & 1 ? -1 : 1);
      }
      return normalize(v);
    });
  }
}
