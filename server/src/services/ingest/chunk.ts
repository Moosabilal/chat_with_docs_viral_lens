import { tableText } from "../../lib/table.js";
import type { TableData } from "../../types.js";
import type { ExtractedPage } from "./types.js";

export interface RawChunk {
  page: number;
  kind: "text" | "table";
  text: string;
  table?: TableData;
}

interface Opts {
  target: number;
  max: number;
  overlap: number;
  tableMax: number;
}
const DEFAULTS: Opts = { target: 900, max: 1300, overlap: 150, tableMax: 1500 };

const isHeadingLike = (p: string) => p.length < 80 && !/[.;:!?]$/.test(p);

function splitLong(p: string, target: number): string[] {
  if (p.length <= target * 1.4) return [p];
  const sentences = p.split(/(?<=[.!?])\s+/);
  const out: string[] = [];
  let cur = "";
  for (const s of sentences) {
    if (cur && cur.length + s.length + 1 > target) {
      out.push(cur);
      cur = s;
    } else cur = cur ? `${cur} ${s}` : s;
  }
  if (cur) out.push(cur);
  // Hard-split anything that is still enormous (no punctuation at all).
  return out.flatMap((s) => (s.length > target * 2 ? s.match(new RegExp(`.{1,${target}}(\\s|$)`, "gs")) ?? [s] : [s]));
}

function tail(text: string, n: number): string {
  if (text.length <= n) return "";
  const cut = text.slice(-n);
  const sp = cut.indexOf(" ");
  return sp === -1 ? cut : cut.slice(sp + 1);
}

function packText(paragraphs: string[], page: number, o: Opts): RawChunk[] {
  const out: RawChunk[] = [];
  let cur: string[] = [];
  let len = 0;
  const emit = () => {
    if (cur.length) out.push({ page, kind: "text", text: cur.join("\n") });
  };
  for (const p of paragraphs.flatMap((x) => splitLong(x, o.target))) {
    if (cur.length && len + p.length + 1 > o.target) {
      let carry: string[] = [];
      if (cur.length > 1 && isHeadingLike(cur[cur.length - 1]!)) carry = [cur.pop()!];
      const joined = cur.join("\n");
      emit();
      if (carry.length === 0) {
        const t = tail(joined, o.overlap);
        if (t) carry = [t];
      }
      cur = carry;
      len = carry.reduce((n, c) => n + c.length + 1, 0);
    }
    cur.push(p);
    len += p.length + 1;
  }
  emit();
  return out;
}

function packTable(caption: string | undefined, head: string[], rows: string[][], page: number, o: Opts): RawChunk[] {
  const out: RawChunk[] = [];
  let start = 0;
  while (start < rows.length) {
    let end = start;
    let size = tableText(caption, head, []).length;
    while (end < rows.length) {
      const add = head.length * 8 + rows[end]!.join(" ").length + head.join(" ").length;
      if (end > start && size + add > o.tableMax) break;
      size += add;
      end++;
    }
    const group = rows.slice(start, end);
    out.push({
      page,
      kind: "table",
      text: tableText(caption, head, group),
      table: { caption, head, rows: group, rowStart: start },
    });
    start = end;
  }
  return out;
}

/** Chunks never cross a page boundary (so citations name the right page) and tables are never flattened into prose. */
export function chunkPages(pages: ExtractedPage[], opts: Partial<Opts> = {}): RawChunk[] {
  const o = { ...DEFAULTS, ...opts };
  const out: RawChunk[] = [];
  for (const pg of pages) {
    let buf: string[] = [];
    const flush = () => {
      out.push(...packText(buf, pg.page, o));
      buf = [];
    };
    for (const b of pg.blocks) {
      if (b.type === "text") buf.push(b.text);
      else {
        flush();
        out.push(...packTable(b.caption, b.head, b.rows, pg.page, o));
      }
    }
    flush();
  }
  return out;
}
