"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUp, FileText, FileUp, LogOut, Menu, ShieldCheck, SearchX, Sparkles, Table2, Trash2, TriangleAlert, X } from "lucide-react";
import Logo from "@/components/Logo";
import Library from "@/components/Library";
import ServerWakeBanner from "@/components/ServerWakeBanner";
import SourcePanel from "@/components/SourcePanel";
import { useServerWake } from "@/hooks/useServerWake";
import { ApiError, askQuestion, deleteDocument, listDocuments, logout, me, uploadDocument } from "@/lib/api";
import { SUGGESTIONS, type Answer, type Citation, type Doc, type User } from "@/lib/types";

type Msg = { id: string; role: "user" | "assistant"; text: string; answer?: Answer; error?: boolean };

const ease = [0.16, 1, 0.3, 1] as const;

/** Renders **bold** and [n] citation markers. Tolerates half-streamed markup. */
function RichText({ text, citations, onCite }: { text: string; citations: Citation[]; onCite: (c: Citation) => void }) {
  const parts = text.split(/(\*\*[^*]*(?:\*\*|$)|\[\d+\])/g).filter(Boolean);
  return (
    <>
      {parts.map((p, i) => {
        if (p.startsWith("**")) return <strong key={i} className="font-medium text-white">{p.replace(/\*\*/g, "")}</strong>;
        const m = p.match(/^\[(\d+)\]$/);
        if (m) {
          const c = citations.find((x) => x.n === Number(m[1]));
          return c ? (
            <button
              key={i}
              onClick={() => onCite(c)}
              className="mx-0.5 -translate-y-0.5 rounded bg-lens/20 px-1.5 py-0.5 align-baseline font-mono text-[10px] text-lens transition-colors hover:bg-lens hover:text-ink-950"
            >
              {c.n}
            </button>
          ) : null;
        }
        return <span key={i}>{p}</span>;
      })}
    </>
  );
}

function AssistantMessage({
  msg, active, onCite, onDone,
}: { msg: Msg; active: boolean; onCite: (c: Citation) => void; onDone: () => void }) {
  const words = msg.text.split(" ");
  const [count, setCount] = useState(active ? 0 : words.length);
  const done = count >= words.length;
  const answer = msg.answer;
  const citations: Citation[] =
    answer?.kind === "grounded" ? answer.citations : answer?.kind === "no-answer" && answer.closest ? [answer.closest] : [];

  // The answer was fully verified server-side before it was sent; this is only a reveal animation.
  useEffect(() => {
    if (!active) return;
    if (count >= words.length) { onDone(); return; }
    const t = setTimeout(() => setCount((c) => c + 1), 28);
    return () => clearTimeout(t);
  }, [count, active, words.length, onDone]);

  return (
    <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease }} className="flex gap-4">
      <div className={`mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border ${msg.error ? "border-red-400/30 bg-red-400/10 text-red-300" : "border-lens/30 bg-lens/10 text-lens"}`}>
        {msg.error ? <TriangleAlert size={13} /> : <Sparkles size={13} />}
      </div>
      <div className="min-w-0 flex-1">
        <div className={`text-[15px] leading-[1.75] ${msg.error ? "text-red-200/85" : "text-white/85"}`}>
          <RichText text={words.slice(0, count).join(" ")} citations={citations} onCite={onCite} />
          {!done && <span className="ml-0.5 inline-block h-4 w-[2px] translate-y-0.5 animate-pulse bg-lens" />}
        </div>

        {done && answer && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease }} className="mt-4">
            {answer.kind === "no-answer" ? (
              <>
                <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-amber-400/25 bg-amber-400/[0.07] px-3 py-1 text-[11px] text-amber-200/90">
                  <SearchX size={12} />
                  {answer.reason === "no_documents" ? "No documents yet" : answer.reason === "unverified" ? "Couldn't verify an answer" : "No supporting passage found"}
                </div>
                {citations[0] && (
                  <button onClick={() => onCite(citations[0]!)} className="block w-full min-w-0 rounded-xl border border-dashed border-white/10 p-3 text-left transition-colors hover:border-white/25">
                    <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/30">Closest passage · not an answer</div>
                    <div className="mt-1 truncate text-xs text-white/50">{citations[0].docName} · {citations[0].locator}</div>
                  </button>
                )}
              </>
            ) : (
              <>
                <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-400/[0.06] px-3 py-1 text-[11px] text-emerald-300/90">
                  <ShieldCheck size={12} /> Quotes verified in {citations.length} source{citations.length === 1 ? "" : "s"}
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {citations.map((c, i) => (
                    <motion.button
                      key={c.n}
                      initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.1, ease }}
                      onClick={() => onCite(c)}
                      className="group flex w-full min-w-0 items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.025] p-3 text-left transition-all duration-300 hover:border-lens/40 hover:bg-lens/[0.05]"
                    >
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-lens/15 font-mono text-[11px] text-lens">{c.n}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs text-white/80">{c.docName}</span>
                        <span className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] text-white/35">
                          {c.kind === "table" ? <Table2 size={10} /> : <FileText size={10} />} {c.locator} · v{c.version}
                        </span>
                      </span>
                    </motion.button>
                  ))}
                </div>
              </>
            )}
          </motion.div>
        )}
      </div>
    </motion.div>
  );
}

export default function Workspace() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [docs, setDocs] = useState<Doc[]>([]);
  const [docsLoaded, setDocsLoaded] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [streamingId, setStreamingId] = useState<string | null>(null);
  const [citation, setCitation] = useState<Citation | null>(null);
  const [toDelete, setToDelete] = useState<Doc | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState<{ text: string; tone: "ok" | "error" } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [libOpen, setLibOpen] = useState(false);
  const [slowBusy, setSlowBusy] = useState(false);
  const { status: wakeStatus, elapsedSec: wakeElapsedSec, start: startWake, retry: retryWake } = useServerWake({ autoStart: true });

  const fileRef = useRef<HTMLInputElement>(null);
  const replaceTarget = useRef<Doc | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const prevStatus = useRef<Map<string, Doc["status"]>>(new Map());
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const say = useCallback((text: string, tone: "ok" | "error" = "ok") => {
    setToast({ text, tone });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), tone === "error" ? 6500 : 4500);
  }, []);

  const handleError = useCallback(
    (e: unknown) => {
      if (e instanceof ApiError && e.status === 401) { router.replace("/login"); return; }
      say(e instanceof ApiError ? e.message : "Something went wrong. Please try again.", "error");
    },
    [router, say],
  );

  /* ---------- session + library ---------- */
  const refresh = useCallback(async () => {
    const next = await listDocuments();
    // Announce documents that finished (or failed) since the last look.
    for (const d of next) {
      const was = prevStatus.current.get(d.id);
      if (was === "processing" && d.status === "ready") {
        say(d.version > 1 ? `${d.name} is now v${d.version}. The previous version is retired and no longer used in answers.` : `${d.name} is ready to ask about.`);
      } else if (was === "processing" && d.status === "failed") {
        say(`${d.name} couldn't be processed. ${d.error ?? ""}`.trim(), "error");
      }
    }
    prevStatus.current = new Map(next.map((d) => [d.id, d.status]));
    setDocs(next);
    setDocsLoaded(true);
  }, [say]);

  const loadSession = useCallback(async (isCancelled: () => boolean) => {
    try {
      const u = await me();
      if (isCancelled()) return;
      setUser(u);
      await refresh();
    } catch (e) {
      if (isCancelled()) return;
      if (e instanceof ApiError && e.status === 401) {
        router.replace("/login");
        return;
      }
      if (e instanceof ApiError && (e.status === 0 || e.status >= 500)) {
        const up = await startWake();
        if (isCancelled()) return;
        if (up) {
          try {
            const u = await me();
            if (isCancelled()) return;
            setUser(u);
            await refresh();
            return;
          } catch (retryErr) {
            if (isCancelled()) return;
            if (retryErr instanceof ApiError && retryErr.status === 401) {
              router.replace("/login");
              return;
            }
            setDocsLoaded(true);
            handleError(retryErr);
            return;
          }
        }
      }
      setDocsLoaded(true);
      handleError(e);
    }
  }, [refresh, router, handleError, startWake]);

  useEffect(() => {
    let cancelled = false;
    void loadSession(() => cancelled);
    return () => { cancelled = true; };
  }, [loadSession]);

  useEffect(() => {
    if (!busy) {
      setSlowBusy(false);
      return;
    }
    const t = setTimeout(() => setSlowBusy(true), 4000);
    return () => clearTimeout(t);
  }, [busy]);

  // Poll while anything is still being processed.
  const anyProcessing = docs.some((d) => d.status === "processing");
  useEffect(() => {
    if (!anyProcessing) return;
    const t = setInterval(() => { refresh().catch(handleError); }, 1500);
    return () => clearInterval(t);
  }, [anyProcessing, refresh, handleError]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [msgs, busy]);

  /* ---------- upload / versions ---------- */
  async function ingest(files: FileList | File[]) {
    const target = replaceTarget.current;
    replaceTarget.current = null;
    for (const file of Array.from(files)) {
      try {
        const res = await uploadDocument(file, target?.id);
        if (res.duplicate) {
          say(`${res.document.name} is identical to the current version, so nothing changed.`);
          continue;
        }
        prevStatus.current.set(res.document.id, "processing");
        setDocs((prev) => [res.document, ...prev.filter((d) => d.id !== res.document.id)]);
      } catch (e) {
        handleError(e);
      }
    }
  }

  async function confirmDelete() {
    if (!toDelete) return;
    setDeleting(true);
    try {
      const gone = toDelete;
      const ids = new Set(await deleteDocument(gone.id));
      setDocs((p) => p.filter((d) => !ids.has(d.id)));
      // Nothing derived from a deleted document should linger on screen either.
      setMsgs((prev) => {
        const drop = new Set<string>();
        prev.forEach((m, i) => {
          const cites = m.answer?.kind === "grounded" ? m.answer.citations : m.answer?.kind === "no-answer" && m.answer.closest ? [m.answer.closest] : [];
          if (m.role === "assistant" && cites.some((c) => ids.has(c.docId))) {
            drop.add(m.id);
            const before = prev[i - 1];
            if (before?.role === "user") drop.add(before.id);
          }
        });
        return prev.filter((m) => !drop.has(m.id));
      });
      if (citation && ids.has(citation.docId)) setCitation(null);
      setToDelete(null);
      say(`${gone.name} was permanently deleted: the file, its text and its embeddings${ids.size > 1 ? `, including ${ids.size - 1} earlier version${ids.size > 2 ? "s" : ""}` : ""}.`);
    } catch (e) {
      handleError(e);
    } finally {
      setDeleting(false);
    }
  }

  /* ---------- chat ---------- */
  async function send(q: string) {
    const question = q.trim();
    if (!question || busy) return;
    setInput("");
    setBusy(true);
    const history = msgs.filter((m) => !m.error).slice(-6).map((m) => ({ role: m.role, content: m.text }));
    setMsgs((m) => [...m, { id: crypto.randomUUID(), role: "user", text: question }]);
    try {
      const answer = await askQuestion(question, history);
      const id = crypto.randomUUID();
      setMsgs((m) => [...m, { id, role: "assistant", text: answer.text, answer }]);
      setStreamingId(id);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) { router.replace("/login"); return; }
      setMsgs((m) => [...m, { id: crypto.randomUUID(), role: "assistant", error: true, text: e instanceof ApiError ? e.message : "Something went wrong. Please try again." }]);
    } finally {
      setBusy(false);
    }
  }

  const onStreamDone = useCallback(() => setStreamingId(null), []);

  async function doLogout() {
    try { await logout(); } finally { router.push("/login"); }
  }

  const readyCount = docs.filter((d) => d.status === "ready").length;
  const hasCurrentDocs = docs.some((d) => d.status !== "superseded");

  if (!user) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-6 px-6">
        <span className="relative flex h-3 w-3">
          <span className="absolute inline-flex h-full w-full animate-pulseRing rounded-full bg-lens" />
          <span className="relative inline-flex h-3 w-3 rounded-full bg-lens" />
        </span>
        <ServerWakeBanner
          status={wakeStatus}
          elapsedSec={wakeElapsedSec}
          onRetry={() => {
            void retryWake().then((ok) => {
              if (ok) void loadSession(() => false);
            });
          }}
          className="w-full max-w-md"
        />
      </div>
    );
  }

  const library = (
    <Library
      docs={docs} dragging={dragging}
      onPick={() => { replaceTarget.current = null; fileRef.current?.click(); }}
      onNewVersion={(d) => { replaceTarget.current = d; fileRef.current?.click(); }}
      onDelete={setToDelete}
    />
  );

  return (
    <div
      className="relative flex h-screen flex-col overflow-hidden"
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={(e) => { if (e.currentTarget === e.target) setDragging(false); }}
      onDrop={(e) => { e.preventDefault(); setDragging(false); replaceTarget.current = null; if (e.dataTransfer.files.length) ingest(e.dataTransfer.files); }}
    >
      <input
        ref={fileRef} type="file" multiple hidden accept=".pdf,.docx,.txt,.md"
        onChange={(e) => { if (e.target.files?.length) ingest(e.target.files); e.target.value = ""; }}
      />

      {/* ambient light */}
      <div className="pointer-events-none absolute -top-40 left-1/2 h-[480px] w-[760px] -translate-x-1/2 rounded-full bg-[radial-gradient(ellipse,rgba(255,170,70,0.10),transparent_70%)]" />

      {/* top bar */}
      <header className="relative z-20 flex h-14 shrink-0 items-center justify-between border-b border-white/[0.06] px-4 md:px-6">
        <div className="flex items-center gap-3">
          <button className="rounded-lg p-1.5 text-white/60 hover:bg-white/5 md:hidden" onClick={() => setLibOpen(true)} aria-label="Open library"><Menu size={18} /></button>
          <Logo />
        </div>
        <div className="flex items-center gap-3 text-xs text-white/40">
          <span className="hidden items-center gap-1.5 sm:flex" title={user.email}>
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Private to {user.name.split(" ")[0]}
          </span>
          <button onClick={doLogout} className="flex items-center gap-1.5 rounded-full border border-white/10 px-3 py-1.5 transition-colors hover:border-white/25 hover:text-white">
            <LogOut size={12} /> Log out
          </button>
        </div>
      </header>

      <div className="relative flex min-h-0 flex-1">
        {/* library (desktop) */}
        <aside className="hidden w-[300px] shrink-0 border-r border-white/[0.06] bg-ink-900/40 md:block">{library}</aside>

        {/* library (mobile drawer) */}
        <AnimatePresence>
          {libOpen && (
            <>
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setLibOpen(false)} className="fixed inset-0 z-40 bg-black/70 md:hidden" />
              <motion.aside initial={{ x: "-100%" }} animate={{ x: 0 }} exit={{ x: "-100%" }} transition={{ duration: 0.5, ease }} className="fixed inset-y-0 left-0 z-50 w-[300px] border-r border-white/10 bg-ink-900 md:hidden">
                <button className="absolute right-3 top-3 z-10 rounded-full p-1.5 text-white/50" onClick={() => setLibOpen(false)} aria-label="Close library"><X size={16} /></button>
                {library}
              </motion.aside>
            </>
          )}
        </AnimatePresence>

        {/* chat */}
        <main className="relative flex min-w-0 flex-1 flex-col">
          <div className="flex-1 overflow-y-auto">
            <div className="mx-auto w-full max-w-2xl px-5 py-10">
              {msgs.length === 0 ? (
                docsLoaded && !hasCurrentDocs ? (
                  <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1, ease }} className="pt-[8vh] text-center">
                    <div className="eyebrow mb-4">Your library is empty</div>
                    <h1 className="display text-5xl text-white md:text-6xl">Start with a <em className="text-lens-gradient not-italic">document</em>.</h1>
                    <p className="mx-auto mt-5 max-w-md text-sm leading-relaxed text-white/45">
                      Upload a PDF, Word file or text file. Only you can search it, and you can delete it for good at any time.
                    </p>
                    <button onClick={() => { replaceTarget.current = null; fileRef.current?.click(); }} className="btn-lens mt-9">
                      <FileUp size={16} /> Upload a document
                    </button>
                  </motion.div>
                ) : (
                  <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1, ease }} className="pt-[6vh] text-center">
                    <div className="eyebrow mb-4">{readyCount} document{readyCount === 1 ? "" : "s"} ready</div>
                    <h1 className="display text-5xl text-white md:text-6xl">What do you need to <em className="text-lens-gradient not-italic">know</em>?</h1>
                    <p className="mx-auto mt-5 max-w-md text-sm leading-relaxed text-white/45">
                      Ask anything about your documents. You&apos;ll get the answer, the page it came from, or an honest &ldquo;not found&rdquo;.
                    </p>
                    <div className="mx-auto mt-10 grid max-w-xl gap-2.5 text-left">
                      {SUGGESTIONS.map((s, i) => (
                        <motion.button
                          key={s}
                          initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 + i * 0.1, ease }}
                          onClick={() => send(s)}
                          className="group flex items-center justify-between gap-4 rounded-xl border border-white/[0.07] bg-white/[0.02] px-4 py-3 text-sm text-white/65 transition-all duration-300 hover:border-lens/40 hover:bg-lens/[0.04] hover:text-white"
                        >
                          {s}
                          <ArrowUp size={14} className="shrink-0 rotate-45 text-white/25 transition-all group-hover:text-lens" />
                        </motion.button>
                      ))}
                    </div>
                  </motion.div>
                )
              ) : (
                <div className="space-y-9">
                  {msgs.map((m) =>
                    m.role === "user" ? (
                      <motion.div key={m.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease }} className="flex justify-end">
                        <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md border border-white/10 bg-white/[0.06] px-4 py-3 text-[15px] text-white">{m.text}</div>
                      </motion.div>
                    ) : (
                      <AssistantMessage key={m.id} msg={m} active={streamingId === m.id} onCite={setCitation} onDone={onStreamDone} />
                    ),
                  )}
                  {busy && (
                    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-1.5 pl-11">
                      <div className="flex items-center gap-3 font-mono text-xs text-lens/80">
                        <span className="relative flex h-2.5 w-2.5">
                          <span className="absolute inline-flex h-full w-full animate-pulseRing rounded-full bg-lens" />
                          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-lens" />
                        </span>
                        Searching your documents · verifying every quote
                      </div>
                      {slowBusy && (
                        <p className="text-xs text-white/45">
                          Taking longer than usual — if the server paused after 15 minutes of inactivity, waking up takes ~50 seconds.
                        </p>
                      )}
                    </motion.div>
                  )}
                </div>
              )}
              <div ref={endRef} />
            </div>
          </div>

          {/* composer */}
          <div className="shrink-0 px-5 pb-6 pt-2">
            <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="glass mx-auto flex max-w-2xl items-center gap-2 rounded-2xl p-2 pl-5 transition-shadow duration-500 focus-within:shadow-[0_0_0_1px_rgba(255,180,84,0.5),0_0_50px_-12px_rgba(255,180,84,0.45)]">
              <input
                value={input} onChange={(e) => setInput(e.target.value)} maxLength={2000}
                placeholder="Ask about your documents…"
                className="min-w-0 flex-1 bg-transparent py-2.5 text-[15px] text-white outline-none placeholder:text-white/30"
              />
              <button disabled={!input.trim() || busy} className="flex h-10 w-10 items-center justify-center rounded-xl bg-lens text-ink-950 transition-all duration-300 hover:scale-105 disabled:scale-100 disabled:bg-white/10 disabled:text-white/25" aria-label="Send">
                <ArrowUp size={18} />
              </button>
            </form>
            <p className="mt-3 text-center text-[11px] text-white/25">Answers come only from your current document versions. Check the source before you decide.</p>
          </div>
        </main>

        {/* source panel */}
        <aside className="hidden w-[400px] shrink-0 border-l border-white/[0.06] bg-ink-900/40 xl:block">
          <SourcePanel citation={citation} onClose={() => setCitation(null)} />
        </aside>
        <AnimatePresence>
          {citation && (
            <motion.div
              initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ duration: 0.5, ease }}
              className="fixed inset-x-0 bottom-0 z-40 h-[68vh] rounded-t-3xl border-t border-white/10 bg-ink-900 xl:hidden"
            >
              <SourcePanel citation={citation} onClose={() => setCitation(null)} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* drag overlay */}
      <AnimatePresence>
        {dragging && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="pointer-events-none absolute inset-0 z-50 flex items-center justify-center bg-ink-950/80 backdrop-blur-sm">
            <div className="rounded-3xl border border-dashed border-lens/60 px-16 py-12 text-center">
              <div className="display text-4xl text-white">Drop to add to your library</div>
              <div className="mt-2 text-sm text-white/40">Only you will be able to search it</div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* delete modal */}
      <AnimatePresence>
        {toDelete && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-6 backdrop-blur-sm" onClick={() => !deleting && setToDelete(null)}>
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 16 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96 }} transition={{ duration: 0.45, ease }}
              onClick={(e) => e.stopPropagation()} className="glass w-full max-w-md rounded-3xl p-8"
            >
              <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-full bg-red-500/10 text-red-400"><Trash2 size={18} /></div>
              <h3 className="display text-3xl text-white">Delete permanently?</h3>
              <p className="mt-3 truncate text-sm text-white/70">{toDelete.name}</p>
              <ul className="mt-4 space-y-1.5 text-sm text-white/45">
                <li>· The original file is erased</li>
                <li>· Every extracted passage and table is erased</li>
                <li>· Search embeddings are erased</li>
                {toDelete.status !== "superseded" && docs.some((d) => d.familyId === toDelete.familyId && d.status === "superseded") && <li>· All earlier versions are erased too</li>}
              </ul>
              <p className="mt-4 text-xs text-white/35">This cannot be undone and there is no trash.</p>
              <div className="mt-7 flex justify-end gap-3">
                <button onClick={() => setToDelete(null)} disabled={deleting} className="btn-ghost !py-2.5">Keep it</button>
                <button onClick={confirmDelete} disabled={deleting} className="inline-flex items-center gap-2 rounded-full bg-red-500 px-6 py-2.5 text-sm font-medium text-white transition-colors hover:bg-red-400 disabled:opacity-60">
                  {deleting ? "Erasing…" : "Delete forever"}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.text} role="status" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }} transition={{ duration: 0.5, ease }}
            className={`glass fixed bottom-32 left-1/2 z-[80] max-w-md -translate-x-1/2 rounded-2xl px-5 py-3 text-center text-[13px] ${toast.tone === "error" ? "!border-red-400/30 text-red-100" : "text-white/85"}`}
          >
            {toast.text}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
