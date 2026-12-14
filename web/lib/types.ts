export type DocStatus = "processing" | "ready" | "failed" | "superseded";
export type IngestStage = "queued" | "parsing" | "tables" | "embedding" | "ready";

export type Doc = {
  id: string;
  familyId: string;
  name: string;
  version: number;
  kind: "pdf" | "docx" | "txt";
  sizeBytes: number;
  status: DocStatus;
  stage: IngestStage;
  pages: number;
  /** DOCX/TXT have no fixed pages: "pages" is then an estimate. */
  pagesApprox: boolean;
  tables: number;
  chunkCount: number;
  error?: string;
  /** Set when the ingest step found text addressed to an AI inside the document. */
  untrustedNotice?: string;
  createdAt: string;
  updatedAt: string;
};

export type Citation = {
  n: number;
  docId: string;
  docName: string;
  version: number;
  page: number;
  /** "Page 17" or, for documents without real pages, "Section 4". */
  locator: string;
  kind: "text" | "table";
  before?: string;
  passage: string;
  after?: string;
  table?: { head: string[]; rows: string[][]; highlightRow: number };
};

export type Answer =
  | { kind: "grounded"; text: string; citations: Citation[] }
  | { kind: "no-answer"; reason: "no_documents" | "not_found" | "unverified"; text: string; closest?: Citation };

export type User = { id: string; name: string; email: string };

export const STAGE_ORDER: IngestStage[] = ["queued", "parsing", "tables", "embedding", "ready"];
export const STAGE_LABEL: Record<IngestStage, string> = {
  queued: "Queued",
  parsing: "Reading pages",
  tables: "Extracting tables",
  embedding: "Embedding passages",
  ready: "Ready",
};

export const SUGGESTIONS = [
  "What notice period or deadlines are mentioned?",
  "What fees, amounts or percentages appear in the tables?",
  "What does it say about termination?",
  "What is the CEO's favourite colour?",
];

export function timeAgo(iso: string): string {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 45) return "Just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  if (s < 86400 * 7) return `${Math.round(s / 86400)} d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
