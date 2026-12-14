import type { ObjectId } from "mongodb";
import type { AppContext } from "../context.js";
import type { TableData } from "../types.js";
import { dot, fromBinary } from "./embeddings/index.js";
import { tokenize } from "../lib/text.js";

export interface Source {
  n: number;
  chunkId: string;
  documentId: string;
  docName: string;
  version: number;
  page: number;
  pagesApprox: boolean;
  kind: "text" | "table";
  text: string;
  table?: TableData;
  flagged: boolean;
  cosine: number;
  coverage: number;
}

export interface Retrieval {
  hasDocuments: boolean;
  sources: Source[];
  /** Cheap pre-check: is anything in the user's library even plausibly about this question? */
  relevant: boolean;
  bestCosine: number;
  bestCoverage: number;
}

export interface Scorable {
  /** Text used for keyword matching (chunk text plus document name). */
  lexical: string;
  vector?: Float32Array;
}

export interface Scored {
  index: number;
  cosine: number;
  bm25: number;
  coverage: number;
  fused: number;
}

const K1 = 1.4;
const B = 0.75;
const RRF_K = 60;

/** Hybrid ranking: BM25 keyword score + cosine similarity, merged with reciprocal-rank fusion. Pure, so it is unit-tested. */
export function scoreChunks(query: string, queryVec: Float32Array | null, items: Scorable[]): Scored[] {
  const qTokens = [...new Set(tokenize(query))];
  const docs = items.map((it) => tokenize(it.lexical));
  const N = docs.length;
  const avgLen = docs.reduce((n, d) => n + d.length, 0) / Math.max(1, N);

  const df = new Map<string, number>();
  for (const d of docs) for (const t of new Set(d)) df.set(t, (df.get(t) ?? 0) + 1);

  const scored: Scored[] = docs.map((d, index) => {
    const tf = new Map<string, number>();
    for (const t of d) tf.set(t, (tf.get(t) ?? 0) + 1);
    let bm25 = 0;
    let hit = 0;
    for (const q of qTokens) {
      const f = tf.get(q) ?? 0;
      if (f === 0) continue;
      hit++;
      const n = df.get(q) ?? 0;
      const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5));
      bm25 += (idf * (f * (K1 + 1))) / (f + K1 * (1 - B + (B * d.length) / (avgLen || 1)));
    }
    const v = items[index]!.vector;
    const cosine = queryVec && v ? dot(queryVec, v) : 0;
    return { index, cosine, bm25, coverage: qTokens.length ? hit / qTokens.length : 0, fused: 0 };
  });

  const byBm25 = [...scored].filter((s) => s.bm25 > 0).sort((a, b) => b.bm25 - a.bm25);
  const byCos = [...scored].filter((s) => items[s.index]!.vector && queryVec).sort((a, b) => b.cosine - a.cosine);
  byBm25.forEach((s, r) => (s.fused += 1 / (RRF_K + r + 1)));
  byCos.forEach((s, r) => (s.fused += 1 / (RRF_K + r + 1)));
  return scored.sort((a, b) => b.fused - a.fused || b.cosine - a.cosine);
}

/** The only place chunks are read for answering. Scoped to ONE user and to READY (current) documents only. */
export async function retrieve(ctx: AppContext, userId: ObjectId, query: string): Promise<Retrieval> {
  const { db, embedder, config } = ctx;

  const docs = await db.documents
    .find({ userId, status: "ready" }, { projection: { name: 1, version: 1, embedModel: 1, pagesApprox: 1 } })
    .toArray();
  if (docs.length === 0) return { hasDocuments: false, sources: [], relevant: false, bestCosine: 0, bestCoverage: 0 };

  const docById = new Map(docs.map((d) => [d._id.toHexString(), d]));
  const chunks = await db.chunks.find({ userId, documentId: { $in: docs.map((d) => d._id) } }).toArray();
  if (chunks.length === 0) return { hasDocuments: true, sources: [], relevant: false, bestCosine: 0, bestCoverage: 0 };

  const [qVec] = await embedder.embed([query], "query");
  const items: Scorable[] = chunks.map((c) => {
    const d = docById.get(c.documentId.toHexString())!;
    return {
      lexical: `${d.name} ${c.text}`,
      // Vectors from a different embedding model live in a different space: never compare them.
      vector: d.embedModel === embedder.model ? fromBinary(c.embedding) : undefined,
    };
  });

  const ranked = scoreChunks(query, qVec ?? null, items);
  const top = ranked.slice(0, config.TOP_K).filter((s) => s.fused > 0);
  const bestCosine = Math.max(0, ...ranked.map((s) => s.cosine));
  const bestCoverage = Math.max(0, ...ranked.map((s) => s.coverage));

  const sources: Source[] = top.map((s, i) => {
    const c = chunks[s.index]!;
    const d = docById.get(c.documentId.toHexString())!;
    return {
      n: i + 1,
      chunkId: c._id.toHexString(),
      documentId: c.documentId.toHexString(),
      docName: d.name,
      version: d.version,
      page: c.page,
      pagesApprox: d.pagesApprox,
      kind: c.kind,
      text: c.text,
      ...(c.table ? { table: c.table } : {}),
      flagged: !!c.flagged,
      cosine: s.cosine,
      coverage: s.coverage,
    };
  });

  return {
    hasDocuments: true,
    sources,
    relevant: bestCosine >= config.MIN_COSINE || bestCoverage >= 0.6,
    bestCosine,
    bestCoverage,
  };
}
