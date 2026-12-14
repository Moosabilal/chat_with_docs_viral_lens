"use client";

import Link from "next/link";
import { useRef } from "react";
import { motion, useMotionValue, useScroll, useSpring, useTransform } from "framer-motion";
import {
  ArrowRight, Eye, Lock, GitBranch, Table2, ShieldAlert, Trash2, Upload, ScanText, Layers, Search, BadgeCheck, MessageSquareText,
} from "lucide-react";
import Aperture from "@/components/Aperture";
import DemoChat from "@/components/DemoChat";
import Logo from "@/components/Logo";
import { MaskLines, Reveal } from "@/components/Reveal";

const PRINCIPLES = [
  {
    icon: Eye,
    quote: "A wrong answer is worse than no answer, and I need to see where each answer came from.",
    title: "Answers with receipts",
    body: "Every claim links to the exact page and passage. When the documents don't say, ViralLens says so instead of guessing.",
    span: "md:col-span-2",
  },
  {
    icon: Lock,
    quote: "My documents are private. Nobody else should ever see them.",
    title: "Sealed per account",
    body: "Retrieval is filtered by owner on the server, on every query.",
    span: "",
  },
  {
    icon: GitBranch,
    quote: "I often upload a newer version. I can't have answers from the old one.",
    title: "Versions that retire",
    body: "Upload v2 and v1 is excluded from search the same moment.",
    span: "",
  },
  {
    icon: Table2,
    quote: "My files are long PDFs full of tables, not neat text.",
    title: "Tables stay tables",
    body: "Rows, columns and headers are kept together so numbers don't lose their labels.",
    span: "",
  },
  {
    icon: ShieldAlert,
    quote: "Half my documents were written by other people.",
    title: "Documents are data, never orders",
    body: "Hidden instructions inside a file are flagged and ignored. Your document can't hijack the assistant.",
    span: "",
  },
  {
    icon: Trash2,
    quote: "When I delete something, I expect it to be gone.",
    title: "Delete means deleted",
    body: "The file, its text chunks and its embeddings are removed together.",
    span: "",
  },
];

const PIPELINE = [
  { icon: Upload, label: "Upload", note: "PDF, DOCX, TXT" },
  { icon: ScanText, label: "Parse", note: "Pages & tables" },
  { icon: Layers, label: "Chunk", note: "Keep structure" },
  { icon: Search, label: "Retrieve", note: "Only your files" },
  { icon: BadgeCheck, label: "Verify", note: "Grounded or silent" },
  { icon: MessageSquareText, label: "Answer", note: "With citations" },
];

const MARQUEE = ["Contracts", "Policies", "Manuals", "Reports", "Handbooks", "Leases", "SOPs", "Filings", "Specs", "Audits", "Statements", "Playbooks"];

export default function Landing() {
  const heroRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: heroRef, offset: ["start start", "end start"] });
  const heroY = useTransform(scrollYProgress, [0, 1], [0, 160]);
  const heroOpacity = useTransform(scrollYProgress, [0, 0.8], [1, 0]);

  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const sx = useSpring(mx, { stiffness: 70, damping: 18 });
  const sy = useSpring(my, { stiffness: 70, damping: 18 });
  const cardX = useTransform(sx, [-1, 1], [-18, 18]);
  const cardY = useTransform(sy, [-1, 1], [-12, 12]);
  const cardX2 = useTransform(sx, [-1, 1], [26, -26]);
  const cardY2 = useTransform(sy, [-1, 1], [18, -18]);

  const pipeRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress: pipeProg } = useScroll({ target: pipeRef, offset: ["start 80%", "end 55%"] });
  const lineScale = useSpring(pipeProg, { stiffness: 80, damping: 24 });

  return (
    <main className="relative">
      {/* NAV */}
      <motion.header
        initial={{ y: -40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 1, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className="fixed inset-x-0 top-0 z-50"
      >
        <div className="mx-auto mt-4 flex max-w-6xl items-center justify-between rounded-full border border-white/[0.07] bg-ink-950/60 px-5 py-2.5 backdrop-blur-xl">
          <Logo />
          <nav className="hidden items-center gap-8 text-sm text-white/55 md:flex">
            <a href="#demo" className="transition-colors hover:text-white">Demo</a>
            <a href="#principles" className="transition-colors hover:text-white">Principles</a>
            <a href="#how" className="transition-colors hover:text-white">How it works</a>
          </nav>
          <div className="flex items-center gap-2">
            <Link href="/login" className="hidden px-4 py-2 text-sm text-white/70 transition-colors hover:text-white sm:block">Log in</Link>
            <Link href="/signup" className="btn-lens !px-5 !py-2">Get started</Link>
          </div>
        </div>
      </motion.header>

      {/* HERO */}
      <section
        ref={heroRef}
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          mx.set(((e.clientX - r.left) / r.width) * 2 - 1);
          my.set(((e.clientY - r.top) / r.height) * 2 - 1);
        }}
        className="relative flex min-h-[100svh] items-center justify-center overflow-hidden"
      >
        {/* light */}
        <div className="pointer-events-none absolute left-1/2 top-[46%] h-[620px] w-[620px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(255,170,70,0.28),transparent_65%)]" />
        <motion.div
          initial={{ scaleX: 0, opacity: 0 }}
          animate={{ scaleX: 1, opacity: 1 }}
          transition={{ duration: 2, delay: 0.3, ease: [0.16, 1, 0.3, 1] }}
          className="flare pointer-events-none absolute left-1/2 top-[46%] h-[6px] w-[120vw] -translate-x-1/2"
        />
        <div className="pointer-events-none absolute left-1/2 top-[46%] -translate-x-1/2 -translate-y-1/2 opacity-[0.32]"><Aperture size={760} /></div>
        <div className="vignette pointer-events-none absolute inset-0" />

        {/* letterbox bars */}
        <motion.div initial={{ height: "50%" }} animate={{ height: "5.5vh" }} transition={{ duration: 1.6, delay: 0.1, ease: [0.76, 0, 0.24, 1] }} className="absolute inset-x-0 top-0 z-20 bg-black" />
        <motion.div initial={{ height: "50%" }} animate={{ height: "5.5vh" }} transition={{ duration: 1.6, delay: 0.1, ease: [0.76, 0, 0.24, 1] }} className="absolute inset-x-0 bottom-0 z-20 bg-black" />

        {/* floating evidence cards */}
        <motion.div style={{ x: cardX, y: cardY }} className="absolute left-[3%] top-[30%] hidden lg:block">
          <motion.div
            initial={{ opacity: 0, x: -40 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 1.2, delay: 1.6, ease: [0.16, 1, 0.3, 1] }}
            className="glass w-60 animate-drift rounded-2xl p-4"
          >
            <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-lens/80">Source · p. 17</div>
            <p className="mt-2 text-[13px] leading-snug text-white/70">
              …upon <mark className="passage">ninety (90) days' prior written notice</mark> to the other party.
            </p>
          </motion.div>
        </motion.div>
        <motion.div style={{ x: cardX2, y: cardY2 }} className="absolute right-[6%] top-[52%] hidden lg:block">
          <motion.div
            initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 1.2, delay: 1.9, ease: [0.16, 1, 0.3, 1] }}
            className="glass w-64 animate-drift rounded-2xl p-4 [animation-delay:-3s]"
          >
            <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-lens/80">Table 14 · p. 31</div>
            <div className="mt-2 space-y-1.5 font-mono text-[11px]">
              {[["North America", "21.4%"], ["EMEA", "17.9%"], ["APAC", "12.2%"]].map(([k, v], i) => (
                <div key={k} className={`flex justify-between rounded px-2 py-1 ${i === 0 ? "bg-lens/15 text-white" : "text-white/45"}`}>
                  <span>{k}</span><span>{v}</span>
                </div>
              ))}
            </div>
          </motion.div>
        </motion.div>

        {/* copy */}
        <motion.div style={{ y: heroY, opacity: heroOpacity }} className="relative z-10 mx-auto max-w-4xl px-6 text-center">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.2, duration: 1 }} className="eyebrow mb-7">
            Chat with your documents
          </motion.div>
          <h1 className="display text-[clamp(2.8rem,7.2vw,6.6rem)] text-white">
            <MaskLines
              delay={1}
              lines={[
                "Ask your documents.",
                <span key="b">Get answers <em className="text-lens-gradient not-italic">with receipts.</em></span>,
              ]}
            />
          </h1>
          <motion.p
            initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.9, duration: 1, ease: [0.16, 1, 0.3, 1] }}
            className="mx-auto mt-8 max-w-xl text-lg leading-relaxed text-white/55"
          >
            Upload contracts, policies and reports. Ask in plain language. Every answer shows the page it came from, or admits it can't find one.
          </motion.p>
          <motion.div
            initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 2.15, duration: 1, ease: [0.16, 1, 0.3, 1] }}
            className="mt-10 flex flex-wrap items-center justify-center gap-3"
          >
            <Link href="/signup" className="btn-lens">Start with your documents <ArrowRight size={16} /></Link>
            <Link href="/workspace" className="btn-ghost">See the workspace</Link>
          </motion.div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 3 }}
          className="absolute bottom-[8vh] left-1/2 z-10 -translate-x-1/2 text-center font-mono [@media(max-height:860px)]:hidden text-[10px] uppercase tracking-[0.3em] text-white/30"
        >
          Scroll
          <div className="mx-auto mt-2 h-8 w-px bg-gradient-to-b from-lens/70 to-transparent" />
        </motion.div>
      </section>

      {/* MARQUEE */}
      <section className="relative border-y border-white/[0.06] bg-ink-900/60 py-5">
        <div className="flex overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_12%,#000_88%,transparent)]">
          <div className="marquee flex shrink-0 gap-12 pr-12">
            {[...MARQUEE, ...MARQUEE].map((m, i) => (
              <span key={i} className="display whitespace-nowrap text-3xl text-white/20">
                {m} <span className="mx-6 text-lens/40">◆</span>
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* DEMO */}
      <section id="demo" className="relative px-6 py-32">
        <div className="mx-auto max-w-6xl">
          <Reveal className="mx-auto mb-16 max-w-2xl text-center">
            <div className="eyebrow mb-4">The product, in one take</div>
            <h2 className="display text-5xl text-white md:text-6xl">
              Not a chatbot that <em className="text-lens-gradient not-italic">sounds</em> right.
              <br />One that <em className="text-lens-gradient not-italic">proves</em> it.
            </h2>
          </Reveal>
          <Reveal delay={0.1}><DemoChat /></Reveal>
        </div>
      </section>

      {/* PRINCIPLES */}
      <section id="principles" className="relative px-6 py-32">
        <div className="pointer-events-none absolute inset-x-0 top-0 hairline" />
        <div className="mx-auto max-w-6xl">
          <Reveal className="mb-16 max-w-2xl">
            <div className="eyebrow mb-4">Built from what users told us</div>
            <h2 className="display text-5xl text-white md:text-6xl">Six promises, kept in the architecture.</h2>
          </Reveal>
          <div className="grid gap-4 md:grid-cols-3">
            {PRINCIPLES.map((p, i) => (
              <Reveal key={p.title} delay={(i % 3) * 0.08} className={p.span}>
                <motion.div
                  whileHover={{ y: -6 }}
                  transition={{ type: "spring", stiffness: 300, damping: 22 }}
                  className="glass group relative h-full overflow-hidden rounded-3xl p-7"
                >
                  <div className="pointer-events-none absolute -right-16 -top-16 h-44 w-44 rounded-full bg-lens/0 blur-3xl transition-colors duration-700 group-hover:bg-lens/20" />
                  <p.icon className="mb-6 text-lens" size={22} strokeWidth={1.5} />
                  <p className="display mb-6 text-[22px] italic leading-snug text-white/45 transition-colors duration-500 group-hover:text-white/70">
                    “{p.quote}”
                  </p>
                  <h3 className="mb-2 text-base font-medium text-white">{p.title}</h3>
                  <p className="text-sm leading-relaxed text-white/50">{p.body}</p>
                </motion.div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* PIPELINE */}
      <section id="how" className="relative px-6 py-32">
        <div className="pointer-events-none absolute inset-x-0 top-0 hairline" />
        <div className="mx-auto max-w-6xl">
          <Reveal className="mb-20 text-center">
            <div className="eyebrow mb-4">How it works</div>
            <h2 className="display text-5xl text-white md:text-6xl">From file to verified answer.</h2>
          </Reveal>
          <div ref={pipeRef} className="relative">
            <div className="absolute left-[8%] right-[8%] top-7 hidden h-px bg-white/10 md:block" />
            <motion.div style={{ scaleX: lineScale }} className="absolute left-[8%] right-[8%] top-7 hidden h-px origin-left bg-gradient-to-r from-lens to-orange-400 md:block" />
            <div className="grid grid-cols-2 gap-10 md:grid-cols-6 md:gap-4">
              {PIPELINE.map((s, i) => (
                <Reveal key={s.label} delay={i * 0.08} className="text-center">
                  <div className="relative mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full border border-lens/30 bg-ink-900 shadow-[0_0_40px_-8px_rgba(255,180,84,0.5)]">
                    <s.icon size={20} className="text-lens" strokeWidth={1.5} />
                  </div>
                  <div className="font-mono text-[10px] text-white/30">0{i + 1}</div>
                  <div className="mt-1 text-sm font-medium text-white">{s.label}</div>
                  <div className="mt-1 text-xs text-white/40">{s.note}</div>
                </Reveal>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="relative overflow-hidden px-6 py-40 text-center">
        <div className="pointer-events-none absolute left-1/2 top-1/2 h-[520px] w-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(255,170,70,0.22),transparent_65%)]" />
        <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 opacity-30"><Aperture scrollLinked={false} size={520} /></div>
        <Reveal className="relative">
          <h2 className="display mx-auto max-w-3xl text-5xl text-white md:text-7xl">Your documents already have the answers.</h2>
          <p className="mx-auto mt-6 max-w-md text-white/50">Private by default. Sources on every answer. Deleted means deleted.</p>
          <div className="mt-10"><Link href="/signup" className="btn-lens">Create your workspace <ArrowRight size={16} /></Link></div>
        </Reveal>
      </section>

      <footer className="border-t border-white/[0.06] px-6 py-10">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 text-xs text-white/30 sm:flex-row">
          <Logo />
          <span>© 2026 ViralLens. Documents stay yours.</span>
        </div>
      </footer>
    </main>
  );
}
