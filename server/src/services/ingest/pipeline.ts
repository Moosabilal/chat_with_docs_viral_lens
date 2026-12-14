import { ObjectId } from "mongodb";
import type { Config } from "../../config.js";
import type { Database } from "../../db.js";
import type { ChunkRecord, DocKind, IngestStage } from "../../types.js";
import type { Embedder } from "../embeddings/index.js";
import { toBinary } from "../embeddings/index.js";
import { chunkPages } from "./chunk.js";
import { extractDocument } from "./extract.js";
import { injectionNotice, looksLikeInjection } from "./injection.js";
import { ExtractError } from "./types.js";

type Deps = { config: Config; db: Database; embedder: Embedder };

const MAX_CHUNKS = 6000;

/** Returns false if the document was deleted while we were working on it. */
async function setStage(db: Database, id: ObjectId, stage: IngestStage): Promise<boolean> {
  const r = await db.documents.updateOne({ _id: id, status: "processing" }, { $set: { stage, updatedAt: new Date() } });
  return r.matchedCount === 1;
}

export async function runIngest(deps: Deps, docId: ObjectId, buf: Buffer, kind: DocKind): Promise<void> {
  const { db, embedder, config } = deps;
  try {
    const doc = await db.documents.findOne({ _id: docId });
    if (!doc || doc.status !== "processing") return;

    if (!(await setStage(db, docId, "parsing"))) return;
    const extracted = await extractDocument(kind, buf, { maxPages: config.MAX_PAGES_PER_DOC });

    if (!(await setStage(db, docId, "tables"))) return;
    const raw = chunkPages(extracted.pages);
    if (raw.length === 0) throw new ExtractError("No text found in this file.");
    if (raw.length > MAX_CHUNKS) throw new ExtractError("This document is too large to index.");
    const flagged = raw.map((c) => looksLikeInjection(c.text));
    const notice = injectionNotice(raw.filter((_, i) => flagged[i]).map((c) => c.page), extracted.pagesApprox);

    if (!(await setStage(db, docId, "embedding"))) return;
    const BATCH = 32;
    for (let i = 0; i < raw.length; i += BATCH) {
      const slice = raw.slice(i, i + BATCH);
      const vectors = await embedder.embed(slice.map((c) => c.text), "document");
      const records: ChunkRecord[] = slice.map((c, k) => ({
        _id: new ObjectId(),
        userId: doc.userId,
        documentId: docId,
        ord: i + k,
        page: c.page,
        kind: c.kind,
        text: c.text,
        embedding: toBinary(vectors[k]!),
        ...(c.table ? { table: c.table } : {}),
        ...(flagged[i + k] ? { flagged: true } : {}),
      }));
      await db.chunks.insertMany(records);
      // Stop early (and clean up) if the user deleted the document mid-way.
      const still = await db.documents.countDocuments({ _id: docId, status: "processing" });
      if (!still) {
        await db.chunks.deleteMany({ documentId: docId });
        return;
      }
    }

    // A new version retires the old one BEFORE becoming searchable: a brief "not found" is safe, a stale answer is not.
    if (doc.supersedes) {
      const retired = await db.documents.updateOne(
        { _id: doc.supersedes, userId: doc.userId, status: "ready" },
        { $set: { status: "superseded", updatedAt: new Date() } },
      );
      if (retired.matchedCount === 1) await db.chunks.deleteMany({ documentId: doc.supersedes });
    }

    const done = await db.documents.updateOne(
      { _id: docId, status: "processing" },
      {
        $set: {
          status: "ready",
          stage: "ready",
          pages: extracted.pageCount,
          pagesApprox: extracted.pagesApprox,
          tables: extracted.tables,
          chunkCount: raw.length,
          embedModel: embedder.model,
          updatedAt: new Date(),
          ...(notice ? { untrustedNotice: notice } : {}),
        },
        $unset: { supersedes: "" },
      },
    );
    if (done.matchedCount === 0) await db.chunks.deleteMany({ documentId: docId });
  } catch (e) {
    const message = e instanceof ExtractError ? e.message : "Processing failed. Please try uploading again.";
    if (!(e instanceof ExtractError)) console.error("[ingest] failed:", (e as Error).message);
    await db.chunks.deleteMany({ documentId: docId }).catch(() => undefined);
    await db.documents
      .updateOne(
        { _id: docId, status: "processing" },
        { $set: { status: "failed", error: message, updatedAt: new Date() }, $unset: { supersedes: "" } },
      )
      .catch(() => undefined);
  }
}
