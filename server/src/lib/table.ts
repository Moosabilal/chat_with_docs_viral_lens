/** One table row rendered with its column names, so a number never loses its label: "Region: EMEA | Margin: 17.9%". */
export function rowLine(head: string[], row: string[]): string {
  return head.map((h, i) => `${h}: ${row[i] ?? ""}`).join(" | ");
}

export function tableText(caption: string | undefined, head: string[], rows: string[][]): string {
  return [`Table${caption ? `: ${caption}` : ""}`, `Columns: ${head.join(" | ")}`, ...rows.map((r) => rowLine(head, r))].join("\n");
}
