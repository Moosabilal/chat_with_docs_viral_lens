import mammoth from "mammoth";
import { parseDocument } from "htmlparser2";
import { isTag, type ChildNode, type Element } from "domhandler";
import { findAll, textContent } from "domutils";
import { ExtractError, paginate, type Block, type Extracted } from "./types.js";

const clean = (s: string) => s.replace(/\s+/g, " ").trim();

export async function extractDocx(buf: Buffer): Promise<Extracted & { tables: number }> {
  let html: string;
  try {
    const res = await mammoth.convertToHtml(
      { buffer: buf },
      // Never inline images: they are large and we don't index them.
      { convertImage: mammoth.images.imgElement(async () => ({ src: "" })) },
    );
    html = res.value.replace(/<br\s*\/?>/gi, " ");
  } catch {
    throw new ExtractError("This DOCX could not be read. It may be corrupted or not a real Word document.");
  }

  const doc = parseDocument(html);
  const blocks: Block[] = [];
  let tables = 0;

  const visit = (nodes: ChildNode[]) => {
    for (const n of nodes) {
      if (!isTag(n)) continue;
      const el = n as Element;
      if (el.name === "table") {
        const rows = findAll((e) => e.name === "tr", el.children).map((tr) =>
          findAll((e) => e.name === "td" || e.name === "th", tr.children)
            // keep only the outermost cells of this row
            .filter((c) => c.parent === tr || (c.parent as Element | null)?.name === "tbody")
            .map((c) => clean(textContent(c))),
        ).filter((r) => r.some(Boolean));
        if (rows.length >= 2) {
          const width = Math.max(...rows.map((r) => r.length));
          const pad = (r: string[]) => [...r, ...Array<string>(width - r.length).fill("")];
          const head = pad(rows[0]!).map((h, i) => h || `Column ${i + 1}`);
          blocks.push({ type: "table", head, rows: rows.slice(1).map(pad) });
          tables++;
        } else if (rows.length === 1) {
          blocks.push({ type: "text", text: rows[0]!.join(" ") });
        }
      } else if (el.name === "ul" || el.name === "ol") {
        const items = findAll((e) => e.name === "li", el.children).map((li) => `• ${clean(textContent(li))}`);
        if (items.length) blocks.push({ type: "text", text: items.join("\n") });
      } else if (/^(p|h[1-6]|blockquote|pre)$/.test(el.name)) {
        const t = clean(textContent(el));
        if (t) blocks.push({ type: "text", text: t });
      } else {
        visit(el.children);
      }
    }
  };
  visit(doc.children);
  return { ...paginate(blocks), tables };
}
