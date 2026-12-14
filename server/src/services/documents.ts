import path from "node:path";
import { ObjectId } from "mongodb";
import type { AppContext } from "../context.js";
import { HttpError, badRequest, conflict, notFound } from "../lib/errors.js";
import { sha256Hex } from "../lib/crypto.js";
import type { DocumentRecord } from "../types.js";
import { runIngest } from "./ingest/pipeline.js";
import { sniffKind } from "./ingest/extract.js";

export interface ApiDoc {
  id: string;
  familyId: string;
  name: string;
  version: number;
  kind: DocumentRecord["kind"];
  sizeBytes: number;
  status: "processing" | "ready" | "failed" | "superseded";
  stage: DocumentRecord["stage"];
  pages: number;
  pagesApprox: boolean;
  tables: number;
  chunkCount: number;
  error?: string;
  untrustedNotice?: string;
  createdAt: string;
  updatedAt: string;
}

export function toApiDoc(d: DocumentRecord): ApiDoc {
  return {
    id: d._id.toHexString(),
    familyId: d.familyId.toHexString(),
    name: d.name,
    version: d.version,
    kind: d.kind,
    sizeBytes: d.sizeBytes,
    status: d.status === "deleting" ? "failed" : d.status,
    stage: d.stage,
    pages: d.pages,
    pagesApprox: d.pagesApprox,
    tables: d.tables,
    chunkCount: d.chunkCount,
    ...(d.error ? { error: d.error } : {}),
    ...(d.untrustedNotice ? { untrustedNotice: d.untrustedNotice } : {}),
    createdAt: d.createdAt.toISOString(),
    updatedAt: d.updatedAt.toISOString(),
  };
}

export function parseObjectId(id: string): ObjectId {
  if (!ObjectId.isValid(id) || id.length !== 24) throw notFound("Document not found.");
  return new ObjectId(id);
}

function cleanFilename(original: string): string {
  // multer hands us latin1-decoded bytes; recover UTF-8 names when that round-trips cleanly.
  let name = original;
  const recovered = Buffer.from(original, "latin1").toString("utf8");
  if (!recovered.includes("�")) name = recovered;
  name = path.basename(name.replace(/\\/g, "/")).replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 200);
  return name || "document";
}

export async function listDocuments(ctx: AppContext, userId: ObjectId): Promise<ApiDoc[]> {
  const docs = await ctx.db.documents
    .find({ userId, status: { $ne: "deleting" } })
    .sort({ createdAt: -1 })
    .toArray();
  return docs.map(toApiDoc);
}

export async function getOwnedDocument(ctx: AppContext, userId: ObjectId, id: string): Promise<DocumentRecord> {
  const doc = await ctx.db.documents.findOne({ _id: parseObjectId(id), userId, status: { $ne: "deleting" } });
  if (!doc) throw notFound("Document not found.");
  return doc;
}

export interface UploadResult {
  document: ApiDoc;
  replaces?: { id: string; version: number };
  duplicate: boolean;
}

export async function createDocument(
  ctx: AppContext,
  userId: ObjectId,
  file: { originalname: string; buffer: Buffer },
  replacesId?: string,
): Promise<UploadResult> {
  const { db, config } = ctx;
  if (file.buffer.length === 0) throw badRequest("That file is empty.");
  const name = cleanFilename(file.originalname);
  const kind = sniffKind(file.buffer, name);
  if (!kind) throw new HttpError(415, "unsupported_type", "Unsupported file. Upload a PDF, DOCX, TXT or Markdown file.");

  const owned = { userId, status: { $nin: ["deleting"] as DocumentRecord["status"][] } };
  const processing = await db.documents.countDocuments({ userId, status: "processing" });
  if (processing >= 3) throw new HttpError(429, "too_many_processing", "Please wait for your current uploads to finish.");
  const total = await db.documents.countDocuments({ ...owned, status: { $in: ["ready", "processing", "failed"] } });
  if (total >= config.MAX_DOCS_PER_USER) {
    throw conflict(`You've reached the limit of ${config.MAX_DOCS_PER_USER} documents. Delete some to upload more.`, "limit_reached");
  }

  const nameKey = name.toLowerCase();
  const sha256 = sha256Hex(file.buffer);

  // Which existing document does this upload replace? Explicit if asked, otherwise same file name.
  let target: DocumentRecord | null = null;
  if (replacesId) {
    target = await db.documents.findOne({ _id: parseObjectId(replacesId), userId });
    if (!target || target.status !== "ready") throw notFound("The document you are replacing was not found.");
  } else {
    target = await db.documents.findOne({ userId, nameKey, status: "ready" });
    if (!target && (await db.documents.countDocuments({ userId, nameKey, status: "processing" }))) {
      throw conflict("A document with this name is still being processed. Wait for it to finish, then upload the new version.", "in_progress");
    }
  }
  if (target && target.sha256 === sha256) return { document: toApiDoc(target), duplicate: true };

  let version = 1;
  let familyId = new ObjectId();
  if (target) {
    familyId = target.familyId;
    const latest = await db.documents.find({ userId, familyId }).sort({ version: -1 }).limit(1).next();
    version = (latest?.version ?? target.version) + 1;
  }

  // Store the original bytes in GridFS (so deleting really can delete them).
  const upload = db.bucket.openUploadStream(name, { metadata: { userId: userId.toHexString() } });
  await new Promise<void>((resolve, reject) => {
    upload.once("error", reject);
    upload.once("finish", () => resolve());
    upload.end(file.buffer);
  });

  const now = new Date();
  const doc: DocumentRecord = {
    _id: new ObjectId(),
    userId,
    familyId,
    name,
    nameKey,
    version,
    kind,
    sizeBytes: file.buffer.length,
    sha256,
    fileId: upload.id as ObjectId,
    status: "processing",
    stage: "queued",
    pages: 0,
    pagesApprox: kind !== "pdf",
    tables: 0,
    chunkCount: 0,
    ...(target ? { supersedes: target._id } : {}),
    createdAt: now,
    updatedAt: now,
  };
  await db.documents.insertOne(doc);
  ctx.queue.enqueue(() => runIngest(ctx, doc._id, file.buffer, kind));

  return {
    document: toApiDoc(doc),
    ...(target ? { replaces: { id: target._id.toHexString(), version: target.version } } : {}),
    duplicate: false,
  };
}

/**
 * Erase documents completely: they stop being searchable first, then chunks + embeddings, then the stored file,
 * then the record. If the process dies midway, `recoverOnStartup` finishes the job (docs stay in "deleting").
 */
export async function purgeDocuments(ctx: AppContext, docs: DocumentRecord[]): Promise<void> {
  if (docs.length === 0) return;
  const { db } = ctx;
  const ids = docs.map((d) => d._id);
  await db.documents.updateMany({ _id: { $in: ids } }, { $set: { status: "deleting", updatedAt: new Date() } });
  await db.chunks.deleteMany({ documentId: { $in: ids } });
  for (const d of docs) {
    try {
      await db.bucket.delete(d.fileId);
    } catch (e) {
      if (!/FileNotFound/i.test(String((e as Error).name + (e as Error).message))) throw e;
    }
  }
  await db.documents.deleteMany({ _id: { $in: ids } });
}

/** Deleting the current version of a document deletes every version of it. Deleting a retired version removes only that one. */
export async function deleteDocument(ctx: AppContext, userId: ObjectId, id: string): Promise<string[]> {
  const doc = await getOwnedDocument(ctx, userId, id);
  const docs =
    doc.status === "ready" || doc.status === "processing"
      ? await ctx.db.documents.find({ userId, familyId: doc.familyId }).toArray()
      : [doc];
  await purgeDocuments(ctx, docs);
  return docs.map((d) => d._id.toHexString());
}

export async function deleteAccountData(ctx: AppContext, userId: ObjectId): Promise<void> {
  const docs = await ctx.db.documents.find({ userId }).toArray();
  await purgeDocuments(ctx, docs);
  await ctx.db.chunks.deleteMany({ userId });
  await ctx.db.sessions.deleteMany({ userId });
  await ctx.db.users.deleteOne({ _id: userId });
}

/** Runs at boot: fail interrupted ingests, finish interrupted deletes, remove chunks whose document no longer exists. */
export async function recoverOnStartup(ctx: AppContext): Promise<{ failed: number; purged: number; orphans: number }> {
  const { db } = ctx;
  const stuck = await db.documents.find({ status: "processing" }).toArray();
  for (const d of stuck) {
    await db.chunks.deleteMany({ documentId: d._id });
    await db.documents.updateOne(
      { _id: d._id },
      { $set: { status: "failed", error: "Processing was interrupted by a server restart. Please upload it again.", updatedAt: new Date() }, $unset: { supersedes: "" } },
    );
  }
  const deleting = await db.documents.find({ status: "deleting" }).toArray();
  await purgeDocuments(ctx, deleting);

  const liveIds = new Set((await db.documents.find({}, { projection: { _id: 1 } }).toArray()).map((d) => d._id.toHexString()));
  const chunkDocIds = await db.chunks.distinct("documentId");
  const orphanIds = chunkDocIds.filter((id) => !liveIds.has(id.toHexString()));
  if (orphanIds.length) await db.chunks.deleteMany({ documentId: { $in: orphanIds } });
  return { failed: stuck.length, purged: deleting.length, orphans: orphanIds.length };
}
