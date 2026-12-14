"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { motion } from "framer-motion";
import { AlertCircle, ArrowRight, Loader2 } from "lucide-react";
import { ApiError, login, signup } from "@/lib/api";
import { useServerWake } from "@/hooks/useServerWake";
import Aperture from "./Aperture";
import Logo from "./Logo";
import ServerWakeBanner from "./ServerWakeBanner";

export default function AuthShell({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const isSignup = mode === "signup";
  const wake = useServerWake({ autoStart: true });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      if (wake.status !== "ready") {
        const up = await wake.start();
        if (!up) {
          setError("The server is still starting up. Please click \"Check again\" or try once more in a moment.");
          setLoading(false);
          return;
        }
      }
      // The server sets an httpOnly session cookie; the browser never sees the token.
      if (isSignup) await signup(name, email, password);
      else await login(email, password);
      router.push("/workspace");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
      setLoading(false);
    }
  }

  return (
    <main className="relative grid min-h-screen lg:grid-cols-2">
      {/* left: cinematic panel */}
      <section className="relative hidden overflow-hidden border-r border-white/[0.06] lg:block">
        <div className="absolute left-1/2 top-1/2 h-[560px] w-[560px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(255,170,70,0.25),transparent_65%)]" />
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 opacity-60"><Aperture scrollLinked={false} size={640} /></div>
        <div className="vignette absolute inset-0" />
        <div className="absolute left-10 top-8"><Logo /></div>
        <motion.blockquote
          initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5, duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
          className="absolute bottom-14 left-10 right-10"
        >
          <p className="display text-4xl italic text-white/90">“A wrong answer is worse than no answer.”</p>
          <footer className="mt-4 font-mono text-[11px] uppercase tracking-[0.25em] text-lens/70">Why every answer cites its source</footer>
        </motion.blockquote>
      </section>

      {/* right: form */}
      <section className="relative flex items-center justify-center px-6 py-16">
        <div className="absolute left-6 top-6 lg:hidden"><Logo /></div>
        <motion.form
          onSubmit={submit}
          initial={{ opacity: 0, y: 24, filter: "blur(8px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{ duration: 1, ease: [0.16, 1, 0.3, 1] }}
          className="w-full max-w-sm"
        >
          <div className="eyebrow mb-4">{isSignup ? "Create your workspace" : "Welcome back"}</div>
          <h1 className="display mb-8 text-5xl text-white">{isSignup ? "Start asking." : "Back to the reel."}</h1>

          <div className="space-y-4">
            {isSignup && (
              <label className="block">
                <span className="mb-1.5 block text-xs text-white/45">Name</span>
                <input required value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className="input-lens" placeholder="Ada Lovelace" autoComplete="name" />
              </label>
            )}
            <label className="block">
              <span className="mb-1.5 block text-xs text-white/45">Email</span>
              <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input-lens" placeholder="you@company.com" autoComplete="email" />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs text-white/45">Password</span>
              <input required type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={isSignup ? 8 : 1} maxLength={128} className="input-lens" placeholder="At least 8 characters" autoComplete={isSignup ? "new-password" : "current-password"} />
            </label>
          </div>

          <ServerWakeBanner status={wake.status} elapsedSec={wake.elapsedSec} onRetry={wake.retry} className="mt-5" />

          {error && (
            <div role="alert" className="mt-5 flex items-start gap-2 rounded-xl border border-red-400/25 bg-red-400/[0.07] px-3.5 py-3 text-[13px] text-red-200/90">
              <AlertCircle size={15} className="mt-px shrink-0" /> {error}
            </div>
          )}

          <button disabled={loading} className="btn-lens mt-8 w-full disabled:opacity-70">
            {loading ? (
              <span className="inline-flex items-center gap-2">
                <Loader2 size={16} className="animate-spin" />
                {wake.status === "waking" ? "Waiting for server…" : null}
              </span>
            ) : (
              <>{isSignup ? "Create account" : "Log in"} <ArrowRight size={16} /></>
            )}
          </button>

          <p className="mt-6 text-center text-sm text-white/40">
            {isSignup ? "Already have an account? " : "New here? "}
            <Link href={isSignup ? "/login" : "/signup"} className="text-lens hover:underline">
              {isSignup ? "Log in" : "Sign up"}
            </Link>
          </p>
          <p className="mt-8 text-center text-[11px] leading-relaxed text-white/25">
            Your documents are private to your account and can be permanently deleted at any time.
          </p>
        </motion.form>
      </section>
    </main>
  );
}
