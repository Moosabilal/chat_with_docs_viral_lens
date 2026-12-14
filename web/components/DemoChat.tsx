"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { FileText, Table2, ShieldCheck } from "lucide-react";

const QUESTION = "What's the termination notice period?";
const ANSWER =
  "Either party may terminate for convenience with 90 days' written notice. A material breach not cured within 30 days allows immediate termination.";

type Phase = "idle" | "asking" | "thinking" | "answering" | "cited";

/** Auto-playing, looping product demo for the landing page. */
export default function DemoChat() {
  const [phase, setPhase] = useState<Phase>("idle");
  const [typed, setTyped] = useState("");
  const [answerLen, setAnswerLen] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

    (async () => {
      while (!cancelled) {
        setPhase("idle"); setTyped(""); setAnswerLen(0);
        await sleep(900);
        setPhase("asking");
        for (let i = 1; i <= QUESTION.length; i++) {
          if (cancelled) return;
          setTyped(QUESTION.slice(0, i));
          await sleep(34);
        }
        await sleep(300);
        setPhase("thinking");
        await sleep(1400);
        setPhase("answering");
        for (let i = 1; i <= ANSWER.length; i++) {
          if (cancelled) return;
          setAnswerLen(i);
          await sleep(16);
        }
        await sleep(350);
        setPhase("cited");
        await sleep(5200);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const showAnswer = phase === "answering" || phase === "cited";

  return (
    <div className="glass relative mx-auto w-full max-w-5xl overflow-hidden rounded-3xl">
      {/* window chrome */}
      <div className="flex items-center gap-2 border-b border-white/[0.06] px-5 py-3">
        <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
        <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
        <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
        <span className="ml-3 font-mono text-[11px] text-white/35">Northwind MSA · v3 · 42 pages</span>
      </div>

      <div className="grid min-h-[380px] md:grid-cols-[1.15fr_1fr]">
        {/* chat side */}
        <div className="flex flex-col gap-5 p-6 md:p-8">
          <div className="ml-auto min-h-[44px] max-w-[85%] rounded-2xl rounded-br-md border border-white/10 bg-white/[0.06] px-4 py-3 text-white">
            {typed || <span className="text-white/25">Ask anything…</span>}
            {phase === "asking" && <span className="ml-0.5 inline-block h-4 w-[2px] translate-y-0.5 animate-pulse bg-lens" />}
          </div>

          <AnimatePresence>
            {phase === "thinking" && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex items-center gap-3 font-mono text-xs text-lens/80">
                <span className="relative flex h-2.5 w-2.5">
                  <span className="absolute inline-flex h-full w-full animate-pulseRing rounded-full bg-lens" />
                  <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-lens" />
                </span>
                Searching 42 pages · checking 2 passages against the question
              </motion.div>
            )}
          </AnimatePresence>

          {showAnswer && (
            <div className="max-w-[92%] text-[15px] leading-relaxed text-white/90">
              {ANSWER.slice(0, answerLen)}
              {phase === "cited" && (
                <>
                  {" "}
                  <motion.sup initial={{ scale: 0 }} animate={{ scale: 1 }} className="ml-0.5 rounded bg-lens/20 px-1.5 py-0.5 font-mono text-[10px] text-lens">1</motion.sup>
                  <motion.sup initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.1 }} className="ml-1 rounded bg-lens/20 px-1.5 py-0.5 font-mono text-[10px] text-lens">2</motion.sup>
                </>
              )}
            </div>
          )}

          {phase === "cited" && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mt-auto flex items-center gap-2 text-xs text-emerald-300/90">
              <ShieldCheck size={14} /> Every claim is backed by a passage in your document
            </motion.div>
          )}
        </div>

        {/* source side */}
        <div className="relative border-t border-white/[0.06] bg-black/20 p-6 md:border-l md:border-t-0 md:p-8">
          <div className="mb-4 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-white/35">
            <FileText size={13} /> Source · page 17
          </div>
          <div className="relative rounded-2xl border border-white/[0.07] bg-ink-900/80 p-5 font-serif text-[13px] leading-relaxed text-white/45">
            <p>14.1 Term. This Agreement commences on the Effective Date and continues for an initial term of thirty-six (36) months.</p>
            <p className="mt-3">
              <motion.span
                initial={false}
                animate={{ backgroundSize: phase === "cited" ? "100% 100%" : "0% 100%" }}
                transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
                className={`rounded-sm px-0.5 transition-colors duration-700 ${phase === "cited" ? "text-white" : ""}`}
                style={{
                  backgroundImage: "linear-gradient(rgba(255,180,84,0.28), rgba(255,180,84,0.28))",
                  backgroundRepeat: "no-repeat",
                  backgroundPosition: "left center",
                  WebkitBoxDecorationBreak: "clone",
                  boxDecorationBreak: "clone",
                }}
              >
                14.2 Termination for Convenience. Either party may terminate this Agreement for any reason upon ninety (90) days' prior written notice.
              </motion.span>
            </p>
            <p className="mt-3">Termination under this clause does not relieve the Client of fees accrued to the termination date…</p>

            {/* scan line */}
            {phase === "thinking" && (
              <div className="pointer-events-none absolute inset-x-0 top-0 h-full overflow-hidden rounded-2xl">
                <div className="absolute inset-x-0 h-16 animate-sweep bg-gradient-to-b from-transparent via-lens/25 to-transparent" />
              </div>
            )}
          </div>
          <div className="mt-4 flex items-center gap-2 text-xs text-white/35">
            <Table2 size={13} /> Tables are read as tables, not flattened text
          </div>
        </div>
      </div>
    </div>
  );
}
