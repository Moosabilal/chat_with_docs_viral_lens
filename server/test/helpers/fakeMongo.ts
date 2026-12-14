/**
 * Minimal in-memory stand-in for the parts of the MongoDB driver this app uses, so the API tests can run with no
 * database. Set TEST_MONGODB_URI to run the SAME tests against a real MongoDB instead (recommended before shipping).
 */
import { Readable, Writable } from "node:stream";
import { MongoServerError, ObjectId } from "mongodb";
import type { Database } from "../../src/db.js";

type Doc = Record<string, any>;

function eq(a: unknown, b: unknown): boolean {
  if (a instanceof ObjectId || b instanceof ObjectId) return String(a) === String(b);
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  return a === b;
}

function matchValue(actual: unknown, cond: unknown): boolean {
  if (cond && typeof cond === "object" && !(cond instanceof ObjectId) && !(cond instanceof Date)) {
    const ops = cond as Doc;
    return Object.entries(ops).every(([op, v]) => {
      switch (op) {
        case "$in": return (v as unknown[]).some((x) => eq(x, actual));
        case "$nin": return !(v as unknown[]).some((x) => eq(x, actual));
        case "$ne": return !eq(actual, v);
        default: throw new Error(`fakeMongo: unsupported operator ${op}`);
      }
    });
  }
  return eq(actual, cond);
}

const matches = (doc: Doc, filter: Doc): boolean => Object.entries(filter).every(([k, c]) => matchValue(doc[k], c));

class Cursor {
  private docs: Doc[];
  constructor(docs: Doc[]) { this.docs = docs; }
  sort(spec: Doc) {
    const [[k, dir]] = Object.entries(spec) as [[string, number]];
    this.docs.sort((a, b) => (a[k] > b[k] ? 1 : a[k] < b[k] ? -1 : 0) * dir);
    return this;
  }
  limit(n: number) { this.docs = this.docs.slice(0, n); return this; }
  async toArray() { return this.docs; }
  async next() { return this.docs[0] ?? null; }
}

class Collection {
  docs: Doc[] = [];
  unique: string[] = [];
  async createIndex(spec: Doc, opts?: Doc) {
    if (opts?.unique) this.unique.push(Object.keys(spec)[0]!);
    return "idx";
  }
  private checkUnique(d: Doc) {
    for (const k of this.unique) {
      if (this.docs.some((x) => x[k] === d[k])) {
        throw new MongoServerError({ message: "E11000 duplicate key", code: 11000 });
      }
    }
  }
  async insertOne(d: Doc) {
    const doc = { ...d, _id: d._id ?? new ObjectId() };
    this.checkUnique(doc);
    this.docs.push(doc);
    return { insertedId: doc._id };
  }
  async insertMany(ds: Doc[]) { for (const d of ds) await this.insertOne(d); return { insertedCount: ds.length }; }
  find(filter: Doc = {}) { return new Cursor(this.docs.filter((d) => matches(d, filter))); }
  async findOne(filter: Doc = {}) { return this.docs.find((d) => matches(d, filter)) ?? null; }
  async countDocuments(filter: Doc = {}) { return this.docs.filter((d) => matches(d, filter)).length; }
  async distinct(key: string) { return [...new Map(this.docs.map((d) => [String(d[key]), d[key]])).values()]; }
  private apply(d: Doc, upd: Doc) {
    for (const [k, v] of Object.entries((upd.$set ?? {}) as Doc)) d[k] = v;
    for (const k of Object.keys((upd.$unset ?? {}) as Doc)) delete d[k];
  }
  async updateOne(filter: Doc, upd: Doc) {
    const d = this.docs.find((x) => matches(x, filter));
    if (d) this.apply(d, upd);
    return { matchedCount: d ? 1 : 0 };
  }
  async updateMany(filter: Doc, upd: Doc) {
    const hit = this.docs.filter((x) => matches(x, filter));
    hit.forEach((d) => this.apply(d, upd));
    return { matchedCount: hit.length };
  }
  async deleteOne(filter: Doc) {
    const i = this.docs.findIndex((x) => matches(x, filter));
    if (i >= 0) this.docs.splice(i, 1);
    return { deletedCount: i >= 0 ? 1 : 0 };
  }
  async deleteMany(filter: Doc) {
    const before = this.docs.length;
    this.docs = this.docs.filter((x) => !matches(x, filter));
    return { deletedCount: before - this.docs.length };
  }
}

class Bucket {
  files = new Map<string, Buffer>();
  openUploadStream() {
    const id = new ObjectId();
    const parts: Buffer[] = [];
    const w = new Writable({
      write: (chunk, _e, cb) => { parts.push(Buffer.from(chunk)); cb(); },
      final: (cb) => { this.files.set(id.toHexString(), Buffer.concat(parts)); cb(); },
    });
    return Object.assign(w, { id });
  }
  openDownloadStream(id: ObjectId) {
    const buf = this.files.get(id.toHexString());
    if (!buf) return new Readable({ read() { this.destroy(new Error("FileNotFound")); } });
    return Readable.from([buf]);
  }
  async delete(id: ObjectId) {
    if (!this.files.delete(id.toHexString())) throw new Error(`FileNotFound: file ${id} was not found`);
  }
}

function withUnique(...keys: string[]): Collection {
  const c = new Collection();
  c.unique.push(...keys);
  return c;
}

export function createFakeDatabase(): Database {
  return {
    users: withUnique("email"), sessions: withUnique("tokenHash"), documents: new Collection(), chunks: new Collection(),
    bucket: new Bucket(), client: null, db: null, close: async () => undefined,
  } as unknown as Database;
}

export const fakeFileCount = (db: Database) => (db.bucket as unknown as Bucket).files.size;
