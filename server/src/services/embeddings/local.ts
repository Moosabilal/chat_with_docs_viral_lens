import { normalize, type Embedder } from "./index.js";

type Extractor = (
  input: string[],
  opts: { pooling: "mean"; normalize: boolean },
) => Promise<{ data: Float32Array | number[]; dims: number[] }>;

/**
 * Runs a small sentence-embedding model inside this process via transformers.js (ONNX).
 * Documents never leave the server for embedding. The model (~25 MB) is downloaded once on first start.
 */
export class LocalEmbedder implements Embedder {
  readonly model: string;
  private extractor?: Promise<Extractor>;

  constructor(modelName: string) {
    this.model = `local|${modelName}`;
    this.modelName = modelName;
  }
  private readonly modelName: string;

  private load(): Promise<Extractor> {
    this.extractor ??= (async () => {
      const { pipeline } = await import("@huggingface/transformers");
      const p = await pipeline("feature-extraction", this.modelName, { dtype: "q8" });
      return p as unknown as Extractor;
    })();
    return this.extractor;
  }

  async warmup(): Promise<void> {
    try {
      await this.load();
    } catch (e) {
      this.extractor = undefined;
      throw new Error(
        `Could not load the local embedding model "${this.modelName}" (it is downloaded from huggingface.co on first run). ` +
          `Check network access, or set EMBEDDINGS_PROVIDER=openai. Cause: ${(e as Error).message}`,
      );
    }
  }

  async embed(texts: string[]): Promise<Float32Array[]> {
    const extractor = await this.load();
    const out: Float32Array[] = [];
    for (let i = 0; i < texts.length; i += 16) {
      const batch = texts.slice(i, i + 16).map((t) => t.slice(0, 2000));
      const res = await extractor(batch, { pooling: "mean", normalize: true });
      const dim = res.dims[res.dims.length - 1]!;
      const data = res.data instanceof Float32Array ? res.data : Float32Array.from(res.data);
      for (let r = 0; r < batch.length; r++) out.push(normalize(data.slice(r * dim, (r + 1) * dim)));
    }
    return out;
  }
}
