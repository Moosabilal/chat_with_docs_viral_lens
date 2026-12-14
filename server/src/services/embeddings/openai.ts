import { normalize, type Embedder } from "./index.js";

interface Opts {
  apiKey: string;
  baseUrl: string;
  model: string;
}

/** Any OpenAI-compatible POST {baseUrl}/embeddings endpoint. */
export class OpenAICompatibleEmbedder implements Embedder {
  readonly model: string;
  constructor(private readonly opts: Opts) {
    this.model = `${opts.baseUrl}|${opts.model}`;
  }

  async embed(texts: string[]): Promise<Float32Array[]> {
    const out: Float32Array[] = [];
    for (let i = 0; i < texts.length; i += 64) {
      const batch = texts.slice(i, i + 64);
      const res = await fetch(`${this.opts.baseUrl.replace(/\/$/, "")}/embeddings`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${this.opts.apiKey}` },
        body: JSON.stringify({ model: this.opts.model, input: batch, encoding_format: "float" }),
        signal: AbortSignal.timeout(60_000),
      });
      if (!res.ok) throw new Error(`Embedding API returned ${res.status}`);
      const json = (await res.json()) as { data: { index: number; embedding: number[] }[] };
      for (const d of [...json.data].sort((a, b) => a.index - b.index)) out.push(normalize(Float32Array.from(d.embedding)));
    }
    return out;
  }
}
