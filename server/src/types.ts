import type { Binary, ObjectId } from "mongodb";

export type DocKind = "pdf" | "docx" | "txt";
export type DocStatus = "processing" | "ready" | "failed" | "superseded" | "deleting";
export type IngestStage = "queued" | "parsing" | "tables" | "embedding" | "ready";

export interface UserRecord {
  _id: ObjectId;
  email: string;
  name: string;
  passwordHash: string;
  createdAt: Date;
}

export interface SessionRecord {
  _id: ObjectId;
  tokenHash: string;
  userId: ObjectId;
  expiresAt: Date;
  createdAt: Date;
}

export interface DocumentRecord {
  _id: ObjectId;
  userId: ObjectId;
  /** All versions of "the same document" share a familyId. */
  familyId: ObjectId;
  name: string;
  /** Lower-cased name; uploading the same name again creates a new version. */
  nameKey: string;
  version: number;
  kind: DocKind;
  sizeBytes: number;
  sha256: string;
  fileId: ObjectId;
  status: DocStatus;
  stage: IngestStage;
  pages: number;
  /** True for DOCX/TXT, where "page" is an estimate of position, not a real page. */
  pagesApprox: boolean;
  tables: number;
  chunkCount: number;
  embedModel?: string;
  error?: string;
  untrustedNotice?: string;
  /** Set while a new version is processing: the version it will retire once it is ready. */
  supersedes?: ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export interface TableData {
  caption?: string;
  head: string[];
  rows: string[][];
  /** Index of rows[0] within the original table. */
  rowStart: number;
}

export interface ChunkRecord {
  _id: ObjectId;
  userId: ObjectId;
  documentId: ObjectId;
  ord: number;
  page: number;
  kind: "text" | "table";
  text: string;
  /** Float32 little-endian, L2-normalised. */
  embedding: Binary;
  table?: TableData;
  flagged?: boolean;
}
