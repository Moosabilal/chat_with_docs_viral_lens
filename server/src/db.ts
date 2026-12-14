import { GridFSBucket, MongoClient, type Collection, type Db } from "mongodb";
import type { ChunkRecord, DocumentRecord, SessionRecord, UserRecord } from "./types.js";

export interface Database {
  client: MongoClient;
  db: Db;
  users: Collection<UserRecord>;
  sessions: Collection<SessionRecord>;
  documents: Collection<DocumentRecord>;
  chunks: Collection<ChunkRecord>;
  bucket: GridFSBucket;
  close(): Promise<void>;
}

export async function connectDb(uri: string, dbName: string): Promise<Database> {
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10_000 });
  await client.connect();
  const db = client.db(dbName);
  const database: Database = {
    client,
    db,
    users: db.collection<UserRecord>("users"),
    sessions: db.collection<SessionRecord>("sessions"),
    documents: db.collection<DocumentRecord>("documents"),
    chunks: db.collection<ChunkRecord>("chunks"),
    bucket: new GridFSBucket(db, { bucketName: "uploads" }),
    close: () => client.close(),
  };
  await ensureIndexes(database);
  return database;
}

async function ensureIndexes(d: Database): Promise<void> {
  await d.users.createIndex({ email: 1 }, { unique: true });
  await d.sessions.createIndex({ tokenHash: 1 }, { unique: true });
  // Expired sessions are also rejected in code, so a missing TTL monitor is harmless.
  await d.sessions.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  await d.sessions.createIndex({ userId: 1 });
  await d.documents.createIndex({ userId: 1, status: 1 });
  await d.documents.createIndex({ userId: 1, familyId: 1, version: -1 });
  await d.chunks.createIndex({ userId: 1, documentId: 1 });
  await d.chunks.createIndex({ documentId: 1 });
}
