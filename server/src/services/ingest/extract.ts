import type { DocKind } from "../../types.js";
import { extractDocx } from "./docx.js";
import { extractPdf } from "./pdf.js";
import { extractTxt } from "./txt.js";
import { ExtractError, type Extracted } from "./types.js";

/** Decide the file type from its CONTENT. The extension and the browser-supplied MIME type are not trusted. */
export function sniffKind(buf: Buffer, filename: string): DocKind | null {
  if (buf.subarray(0, 1024).toString("latin1").includes("%PDF-")) return "pdf";
  if (buf[0] === 0x50 && buf[1] === 0x4b && /\.docx$/i.test(filename)) return "docx";
  if (/\.(txt|md|markdown)$/i.test(filename) && !buf.subarray(0, 8192).includes(0)) return "txt";
  return null;
}

export type ExtractResult = Extracted & { tables: number };

export async function extractDocument(kind: DocKind, buf: Buffer, opts: { maxPages: number }): Promise<ExtractResult> {
  const result = kind === "pdf" ? await extractPdf(buf, opts.maxPages) : kind === "docx" ? await extractDocx(buf) : extractTxt(buf);
  const chars = result.pages.reduce(
    (n, p) => n + p.blocks.reduce((m, b) => m + (b.type === "text" ? b.text.length : [b.head, ...b.rows].flat().join(" ").length), 0),
    0,
  );
  if (chars < 20) {
    throw new ExtractError(
      kind === "pdf"
        ? "No text found. This looks like a scanned PDF (images only). OCR isn't supported yet, so it can't be searched."
        : "No text found in this file.",
    );
  }
  if (kind === "pdf" && chars / result.pageCount < 15) {
    throw new ExtractError(
      "Almost no text was found in this PDF. It looks scanned or image-based. OCR isn't supported yet, so answers would be unreliable.",
    );
  }
  if (result.pagesApprox && result.pageCount > opts.maxPages) {
    throw new ExtractError(`This document is too long (about ${result.pageCount} pages; the limit is ${opts.maxPages}).`);
  }
  return result;
}
