export type Block =
  | { type: "text"; text: string }
  | { type: "table"; caption?: string; head: string[]; rows: string[][] };

export interface ExtractedPage {
  page: number;
  blocks: Block[];
}

export interface Extracted {
  pages: ExtractedPage[];
  pageCount: number;
  /** DOCX and TXT have no fixed pages; "page" is then an estimate of position. */
  pagesApprox: boolean;
}

/** An error whose message is safe to show to the user. */
export class ExtractError extends Error {}

export const APPROX_CHARS_PER_PAGE = 3000;

/** Assign estimated page numbers to a flat list of blocks (DOCX / TXT). */
export function paginate(input: Block[]): Extracted {
  const blocks = attachCaptions(input);
  const pages = new Map<number, Block[]>();
  let chars = 0;
  for (const b of blocks) {
    const page = Math.floor(chars / APPROX_CHARS_PER_PAGE) + 1;
    const list = pages.get(page) ?? [];
    list.push(b);
    pages.set(page, list);
    chars += b.type === "text" ? b.text.length : [b.head, ...b.rows].flat().join(" ").length;
  }
  const out = [...pages.entries()].sort((a, b) => a[0] - b[0]).map(([page, bl]) => ({ page, blocks: bl }));
  return { pages: out, pageCount: out.length || 1, pagesApprox: true };
}

const CAPTION = /^(table|tab\.|figure|fig\.|exhibit|schedule|appendix|annex)\b/i;

/** A short line right before a table ("Table 2 - Paid leave") is the table's caption, not a separate paragraph. */
export function attachCaptions(blocks: Block[]): Block[] {
  const out: Block[] = [];
  for (const b of blocks) {
    if (b.type === "table" && !b.caption) {
      const prev = out[out.length - 1];
      if (prev?.type === "text" && !prev.text.includes("\n") && (CAPTION.test(prev.text) || (prev.text.length <= 100 && !/[.;,]$/.test(prev.text)))) {
        out.pop();
        out.push({ ...b, caption: prev.text });
        continue;
      }
    }
    out.push(b);
  }
  return out;
}
