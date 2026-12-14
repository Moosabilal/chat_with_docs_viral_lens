import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import { ExtractError, type Block, type Extracted, type ExtractedPage } from "./types.js";

interface Cell {
  x0: number;
  x1: number;
  text: string;
}
interface Line {
  y: number;
  h: number;
  cells: Cell[];
  text: string;
}
type Segment = { kind: "text"; lines: Line[] } | { kind: "table"; lines: Line[] };

interface RawItem {
  str: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Group positioned text fragments into visual lines, and split each line into cells at wide horizontal gaps. */
export function buildLines(items: RawItem[]): Line[] {
  const sorted = items.filter((i) => i.str.trim() !== "").sort((a, b) => b.y - a.y || a.x - b.x);
  const groups: RawItem[][] = [];
  let cur: RawItem[] = [];
  let curY = 0;
  for (const it of sorted) {
    const tol = Math.max(2, it.h * 0.5);
    if (cur.length === 0 || Math.abs(it.y - curY) <= tol) {
      if (cur.length === 0) curY = it.y;
      cur.push(it);
    } else {
      groups.push(cur);
      cur = [it];
      curY = it.y;
    }
  }
  if (cur.length) groups.push(cur);

  return groups.map((g) => {
    g.sort((a, b) => a.x - b.x);
    const h = Math.max(...g.map((i) => i.h));
    const colGap = Math.max(8, h * 1.3);
    const cells: Cell[] = [];
    let prevEnd = -Infinity;
    for (const it of g) {
      const last = cells[cells.length - 1];
      const gap = it.x - prevEnd;
      if (last && gap <= colGap) {
        const needsSpace = gap > h * 0.15 && !last.text.endsWith(" ") && !it.str.startsWith(" ");
        last.text += (needsSpace ? " " : "") + it.str;
        last.x1 = it.x + it.w;
      } else {
        cells.push({ x0: it.x, x1: it.x + it.w, text: it.str });
      }
      prevEnd = it.x + it.w;
    }
    for (const c of cells) c.text = c.text.replace(/\s+/g, " ").trim();
    const nonEmpty = cells.filter((c) => c.text);
    return { y: g[0]!.y, h, cells: nonEmpty, text: nonEmpty.map((c) => c.text).join(" ") };
  }).filter((l) => l.cells.length > 0);
}

/** Header/footer lines repeat on most pages ("Page 3 of 42"). They are noise and can pollute citations. */
function stripRepeatedMargins(pages: Line[][]): void {
  if (pages.length < 4) return;
  const key = (l: Line) => l.text.toLowerCase().replace(/\d+/g, "#").trim();
  const counts = new Map<string, number>();
  for (const lines of pages) {
    const keys = new Set<string>();
    if (lines[0]) keys.add(key(lines[0]));
    if (lines.length > 1) keys.add(key(lines[lines.length - 1]!));
    for (const k of keys) counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const threshold = Math.max(3, Math.ceil(pages.length * 0.6));
  for (const lines of pages) {
    while (lines.length > 1 && (counts.get(key(lines[0]!)) ?? 0) >= threshold) lines.shift();
    while (lines.length > 1 && (counts.get(key(lines[lines.length - 1]!)) ?? 0) >= threshold) lines.pop();
  }
}

/** A table is a run of >= 3 consecutive lines that each split into >= 2 cells. */
export function segment(lines: Line[]): Segment[] {
  const out: Segment[] = [];
  let i = 0;
  const pushText = (l: Line) => {
    const last = out[out.length - 1];
    if (last?.kind === "text") last.lines.push(l);
    else out.push({ kind: "text", lines: [l] });
  };
  while (i < lines.length) {
    const l = lines[i]!;
    if (l.cells.length >= 2) {
      let j = i + 1;
      while (j < lines.length && lines[j]!.cells.length >= 2 && lines[j - 1]!.y - lines[j]!.y <= Math.max(l.h, lines[j]!.h) * 2.6) j++;
      if (j - i >= 3) {
        out.push({ kind: "table", lines: lines.slice(i, j) });
        i = j;
        continue;
      }
    }
    pushText(l);
    i++;
  }
  return out;
}

export function buildTable(lines: Line[]): { head: string[]; rows: string[][] } | null {
  const spans = lines
    .flatMap((l) => l.cells.map((c) => [c.x0, c.x1] as [number, number]))
    .sort((a, b) => a[0] - b[0]);
  const cols: [number, number][] = [];
  for (const s of spans) {
    const last = cols[cols.length - 1];
    if (last && s[0] <= last[1] + 1) last[1] = Math.max(last[1], s[1]);
    else cols.push([s[0], s[1]]);
  }
  if (cols.length < 2) return null;
  const colOf = (c: Cell) => {
    const mid = (c.x0 + c.x1) / 2;
    const idx = cols.findIndex(([a, b]) => mid >= a && mid <= b);
    return idx === -1 ? cols.length - 1 : idx;
  };
  const grid = lines.map((l) => {
    const row = Array<string>(cols.length).fill("");
    for (const c of l.cells) {
      const k = colOf(c);
      row[k] = row[k] ? `${row[k]} ${c.text}` : c.text;
    }
    return row;
  });
  const keep = cols.map((_, k) => grid.some((r) => r[k] !== ""));
  const trimmed = grid.map((r) => r.filter((_, k) => keep[k]));
  const head = trimmed[0]!.map((h, k) => h || `Column ${k + 1}`);
  const rows = trimmed.slice(1);
  if (head.length < 2 || rows.length < 2) return null;
  return { head, rows };
}

const CAPTION = /^(table|tab\.|figure|fig\.|exhibit|schedule|appendix|annex)\b/i;

function toParagraphs(lines: Line[]): string[] {
  if (lines.length === 0) return [];
  const widths = lines.map((l) => l.cells[l.cells.length - 1]!.x1 - l.cells[0]!.x0);
  const maxW = Math.max(...widths, 1);
  const paras: string[] = [];
  let buf = "";
  const flush = () => {
    if (buf.trim()) paras.push(buf.trim());
    buf = "";
  };
  lines.forEach((l, idx) => {
    const prev = lines[idx - 1];
    if (prev) {
      const gap = prev.y - l.y;
      const prevShort = widths[idx - 1]! < maxW * 0.6 && /[.:;!?]$/.test(prev.text);
      if (gap > Math.max(prev.h, l.h) * 1.7 || prevShort) flush();
    }
    if (buf && /[a-z]-$/.test(buf) && /^[a-z]/.test(l.text)) buf = buf.slice(0, -1) + l.text;
    else buf = buf ? `${buf} ${l.text}` : l.text;
  });
  flush();
  return paras;
}

function pageToBlocks(lines: Line[]): { blocks: Block[]; tables: number } {
  const segs = segment(lines);
  const blocks: Block[] = [];
  let tables = 0;
  segs.forEach((seg, idx) => {
    if (seg.kind === "text") {
      for (const p of toParagraphs(seg.lines)) blocks.push({ type: "text", text: p });
      return;
    }
    const t = buildTable(seg.lines);
    if (!t) {
      for (const p of toParagraphs(seg.lines)) blocks.push({ type: "text", text: p });
      return;
    }
    let caption: string | undefined;
    const prev = segs[idx - 1];
    if (prev?.kind === "text") {
      const lastLine = prev.lines[prev.lines.length - 1]!;
      const gap = lastLine.y - seg.lines[0]!.y;
      const looksLikeCaption = CAPTION.test(lastLine.text) || (lastLine.text.length <= 100 && !/[.;,]$/.test(lastLine.text));
      if (looksLikeCaption && gap <= Math.max(lastLine.h, seg.lines[0]!.h) * 3) {
        caption = lastLine.text;
        // The caption belongs to the table, not to the preceding paragraph.
        const lastBlock = blocks[blocks.length - 1];
        if (lastBlock?.type === "text" && lastBlock.text.endsWith(caption)) {
          const rest = lastBlock.text.slice(0, -caption.length).trim();
          if (rest) lastBlock.text = rest;
          else blocks.pop();
        }
      }
    }
    blocks.push({ type: "table", caption, ...t });
    tables++;
  });
  return { blocks, tables };
}

export async function extractPdf(buf: Buffer, maxPages: number): Promise<Extracted & { tables: number }> {
  const task = pdfjs.getDocument({
    data: new Uint8Array(buf),
    disableFontFace: true,
    useSystemFonts: false,
    verbosity: 0,
  });
  let pdf: pdfjs.PDFDocumentProxy;
  try {
    pdf = await task.promise;
  } catch (e) {
    const name = (e as { name?: string }).name;
    if (name === "PasswordException") throw new ExtractError("This PDF is password-protected. Remove the password and upload it again.");
    throw new ExtractError("This PDF could not be read. It may be corrupted.");
  }
  try {
    if (pdf.numPages > maxPages) {
      throw new ExtractError(`This PDF has ${pdf.numPages} pages; the limit is ${maxPages}.`);
    }
    const perPage: Line[][] = [];
    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const content = await page.getTextContent();
      const items: RawItem[] = [];
      for (const it of content.items) {
        if (!("str" in it)) continue;
        const [, , , d, x, y] = it.transform as number[];
        items.push({ str: it.str, x: x!, y: y!, w: it.width, h: it.height || Math.abs(d!) || 10 });
      }
      perPage.push(buildLines(items));
      page.cleanup();
    }
    stripRepeatedMargins(perPage);

    let tables = 0;
    const pages: ExtractedPage[] = perPage.map((lines, i) => {
      const r = pageToBlocks(lines);
      tables += r.tables;
      return { page: i + 1, blocks: r.blocks };
    });
    return { pages, pageCount: pdf.numPages, pagesApprox: false, tables };
  } finally {
    await task.destroy();
  }
}
