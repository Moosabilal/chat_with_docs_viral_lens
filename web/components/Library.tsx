"use client";

import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, FileText, GitBranch, Loader2, ShieldAlert, Trash2, Upload, UploadCloud, Check } from "lucide-react";
import { STAGE_LABEL, STAGE_ORDER, timeAgo, type Doc } from "@/lib/types";

type Props = {
  docs: Doc[];
  dragging: boolean;
  onPick: () => void;
  onNewVersion: (d: Doc) => void;
  onDelete: (d: Doc) => void;
};

export default function Library({ docs, dragging, onPick, onNewVersion, onDelete }: Props) {
  const active = docs.filter((d) => d.status !== "superseded");
  const retired = docs.filter((d) => d.status === "superseded");

  return (
    <div className="flex h-full flex-col">
      <div className="p-4">
        <button
          onClick={onPick}
          className={`group relative flex w-full flex-col items-center gap-2 overflow-hidden rounded-2xl border border-dashed px-4 py-6 text-center transition-all duration-500 ${
            dragging ? "border-lens bg-lens/10" : "border-white/[0.12] bg-white/[0.02] hover:border-lens/50 hover:bg-lens/[0.04]"
          }`}
        >
          <UploadCloud size={22} strokeWidth={1.5} className={`transition-transform duration-500 ${dragging ? "-translate-y-1 text-lens" : "text-white/40 group-hover:-translate-y-0.5 group-hover:text-lens"}`} />
          <span className="text-sm text-white/80">Drop documents or <span className="text-lens">browse</span></span>
          <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/30">PDF · DOCX · TXT</span>
        </button>
      </div>

      <div className="flex items-center justify-between px-5 pb-2">
        <span className="eyebrow !text-white/35">Library</span>
        <span className="font-mono text-[11px] text-white/30">{active.length} {active.length === 1 ? "doc" : "docs"}</span>
      </div>

      <div className="flex-1 space-y-1.5 overflow-y-auto px-3 pb-4">
        <AnimatePresence initial={false}>
          {active.map((d) => {
            const stage = Math.max(0, STAGE_ORDER.indexOf(d.stage));
            const processing = d.status === "processing";
            const failed = d.status === "failed";
            return (
              <motion.div
                key={d.id}
                layout
                initial={{ opacity: 0, y: 12, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, x: -30, filter: "blur(6px)" }}
                transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                className="group relative overflow-hidden rounded-xl border border-transparent p-3 transition-colors hover:border-white/[0.08] hover:bg-white/[0.03]"
              >
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.05] text-white/50">
                    <FileText size={15} strokeWidth={1.5} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13px] text-white/90" title={d.name}>{d.name}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[10px] text-white/35">
                      <span className="rounded bg-lens/15 px-1.5 py-0.5 text-lens">v{d.version}</span>
                      {!failed && !processing && <span>{d.pages}{d.pagesApprox ? "~" : ""} pp</span>}
                      {!failed && !processing && <span>{d.tables} tables</span>}
                      <span>{failed || processing ? "" : "· "}{timeAgo(d.updatedAt)}</span>
                    </div>

                    {processing && (
                      <div className="mt-2.5">
                        <div className="flex items-center gap-2 text-[11px] text-lens/90">
                          <Loader2 size={11} className="animate-spin" /> {STAGE_LABEL[d.stage]}
                        </div>
                        <div className="mt-1.5 h-[3px] overflow-hidden rounded-full bg-white/10">
                          <motion.div
                            className="h-full rounded-full bg-gradient-to-r from-lens to-orange-400"
                            animate={{ width: `${((stage + 1) / STAGE_ORDER.length) * 100}%` }}
                            transition={{ duration: 0.8, ease: "easeOut" }}
                          />
                        </div>
                      </div>
                    )}

                    {failed && (
                      <div className="mt-2 flex gap-1.5 rounded-lg border border-red-400/20 bg-red-400/[0.06] p-2 text-[11px] leading-snug text-red-200/85">
                        <AlertCircle size={13} className="mt-px shrink-0" />
                        <span>{d.error ?? "This document could not be processed."}</span>
                      </div>
                    )}

                    {!processing && !failed && d.untrustedNotice && (
                      <div className="mt-2 flex gap-1.5 rounded-lg border border-amber-400/20 bg-amber-400/[0.06] p-2 text-[11px] leading-snug text-amber-200/80">
                        <ShieldAlert size={13} className="mt-px shrink-0" />
                        <span>{d.untrustedNotice}</span>
                      </div>
                    )}
                  </div>
                </div>

                {!processing && (
                  <div className="absolute right-2 top-2 flex gap-1 opacity-0 transition-opacity duration-300 group-hover:opacity-100">
                    {!failed && (
                      <button onClick={() => onNewVersion(d)} title="Upload a new version" className="rounded-md bg-ink-800 p-1.5 text-white/50 hover:text-lens">
                        <Upload size={13} />
                      </button>
                    )}
                    <button onClick={() => onDelete(d)} title="Delete permanently" className="rounded-md bg-ink-800 p-1.5 text-white/50 hover:text-red-400">
                      <Trash2 size={13} />
                    </button>
                  </div>
                )}
              </motion.div>
            );
          })}
        </AnimatePresence>

        {retired.length > 0 && (
          <div className="pt-4">
            <div className="mb-2 flex items-center gap-2 px-2 font-mono text-[10px] uppercase tracking-[0.2em] text-white/25">
              <GitBranch size={11} /> Retired versions · excluded from answers
            </div>
            {retired.map((d) => (
              <div key={d.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-[12px] text-white/30 line-through decoration-white/15">
                <Check size={11} className="shrink-0 no-underline" />
                <span className="truncate">{d.name}</span>
                <span className="ml-auto font-mono text-[10px]">v{d.version}</span>
                <button onClick={() => onDelete(d)} className="text-white/25 hover:text-red-400" title="Delete permanently"><Trash2 size={11} /></button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
