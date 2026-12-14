import { ExtractError, paginate, type Block, type Extracted } from "./types.js";

const isSeparator = (l: string) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l);
const splitRow = (l: string) =>
  l.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());

/** Plain text and Markdown. Pipe tables are recognised; everything else becomes paragraphs. */
export function extractTxt(buf: Buffer): Extracted & { tables: number } {
  const text = buf.toString("utf8").replace(/^﻿/, "").replace(/\r\n?/g, "\n");
  if (text.includes("�") && (text.match(/�/g)?.length ?? 0) > text.length * 0.01) {
    throw new ExtractError("This file doesn't look like UTF-8 text.");
  }
  const lines = text.split("\n");
  const blocks: Block[] = [];
  let para: string[] = [];
  let tables = 0;
  const flush = () => {
    const t = para.join(" ").replace(/\s+/g, " ").trim();
    if (t) blocks.push({ type: "text", text: t });
    para = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]!;
    if (l.includes("|") && lines[i + 1] !== undefined && isSeparator(lines[i + 1]!)) {
      flush();
      const head = splitRow(l);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i]!.includes("|")) rows.push(splitRow(lines[i++]!));
      i--;
      if (rows.length) {
        blocks.push({ type: "table", head, rows: rows.map((r) => head.map((_, k) => r[k] ?? "")) });
        tables++;
      }
    } else if (l.trim() === "") flush();
    else para.push(l.trim());
  }
  flush();
  return { ...paginate(blocks), tables };
}
