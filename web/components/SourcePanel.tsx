"use client";

import { motion } from "framer-motion";
import { FileText, Table2, X, Quote } from "lucide-react";
import { fileUrl } from "@/lib/api";
import type { Citation } from "@/lib/types";

export default function SourcePanel({ citation, onClose }: { citation: Citation | null; onClose: () => void }) {
  if (!citation) {
    return (
      <div className="flex h-full flex-col items-center justify-center px-8 text-center">
        <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-full border border-white/10 text-white/25">
          <Quote size={20} strokeWidth={1.5} />
        </div>
        <p className="display text-2xl text-white/60">Source viewer</p>
        <p className="mt-2 max-w-[220px] text-sm leading-relaxed text-white/35">
          Select a citation in any answer to see the exact passage it came from.
        </p>
      </div>
    );
  }

  return (
    <motion.div
      key={`${citation.docId}-${citation.n}-${citation.page}-${citation.passage.slice(0, 12)}`}
      initial={{ opacity: 0, x: 24 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
      className="flex h-full flex-col"
    >
      <div className="flex items-start justify-between gap-3 border-b border-white/[0.06] p-5">
        <div className="min-w-0">
          <div className="eyebrow mb-2 flex items-center gap-2">
            {citation.kind === "table" ? <Table2 size={12} /> : <FileText size={12} />}
            {citation.locator} · {citation.kind === "table" ? "Table" : "Text"}
          </div>
          <div className="truncate text-sm text-white">{citation.docName}</div>
          <div className="mt-1 flex items-center gap-3 font-mono text-[11px] text-white/35">
            <span>Version {citation.version} · current</span>
            <a href={fileUrl(citation.docId)} className="text-lens/80 transition-colors hover:text-lens">Open original ↓</a>
          </div>
        </div>
        <button onClick={onClose} aria-label="Close source" className="rounded-full p-1.5 text-white/40 transition-colors hover:bg-white/5 hover:text-white">
          <X size={16} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-5">
        {citation.kind === "text" ? (
          <div className="rounded-2xl border border-white/[0.07] bg-ink-900/80 p-5 font-serif text-[14px] leading-[1.75] text-white/40">
            {citation.before}
            <motion.span
              initial={{ backgroundSize: "0% 100%" }}
              animate={{ backgroundSize: "100% 100%" }}
              transition={{ duration: 1.1, delay: 0.25, ease: [0.16, 1, 0.3, 1] }}
              className="rounded-sm px-0.5 text-white"
              style={{
                backgroundImage: "linear-gradient(rgba(255,180,84,0.28), rgba(255,180,84,0.28))",
                backgroundRepeat: "no-repeat",
                backgroundPosition: "left center",
              }}
            >
              {citation.passage}
            </motion.span>
            {citation.after}
          </div>
        ) : (
          citation.table && (
            <div className="overflow-hidden rounded-2xl border border-white/[0.07] bg-ink-900/80">
              <div className="border-b border-white/[0.06] px-4 py-3 text-xs text-white/50">{citation.passage}</div>
              <div className="overflow-x-auto">
                <table className="w-full text-left font-mono text-[11px]">
                  <thead>
                    <tr className="text-white/35">
                      {citation.table.head.map((h) => (
                        <th key={h} className="px-3 py-2.5 font-normal leading-tight">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {citation.table.rows.map((r, i) => (
                      <motion.tr
                        key={i}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.15 + i * 0.07 }}
                        className={i === citation.table!.highlightRow ? "bg-lens/15 text-white" : "text-white/45"}
                      >
                        {r.map((c, j) => (
                          <td key={j} className="border-t border-white/[0.05] px-3 py-2.5">{c}</td>
                        ))}
                      </motion.tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )
        )}
        <p className="mt-4 text-xs leading-relaxed text-white/30">
          This passage is quoted from your file as extracted. If the extraction looks wrong, the answer should not be trusted. Open the original to check.
        </p>
      </div>
    </motion.div>
  );
}
