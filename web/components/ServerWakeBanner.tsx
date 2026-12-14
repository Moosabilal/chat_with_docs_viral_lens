"use client";

import { Clock, RefreshCw } from "lucide-react";
import type { ServerWakeStatus } from "@/hooks/useServerWake";

export default function ServerWakeBanner({
  status,
  elapsedSec,
  onRetry,
  className = "",
}: {
  status: ServerWakeStatus;
  elapsedSec: number;
  onRetry?: () => void;
  className?: string;
}) {
  if (status !== "waking" && status !== "error") return null;

  const isError = status === "error";

  return (
    <div
      role="status"
      aria-live="polite"
      className={`rounded-2xl border px-4 py-3 text-left text-[13px] leading-relaxed ${
        isError
          ? "border-red-400/25 bg-red-400/[0.07] text-red-200/90"
          : "border-lens/25 bg-lens/[0.07] text-white/80"
      } ${className}`}
    >
      <div className="flex items-start gap-3">
        <span className="mt-1 shrink-0 text-lens">
          <Clock size={15} className={isError ? "text-red-300" : "motion-safe:animate-pulse"} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2 font-medium text-white">
            <span>{isError ? "Server is still starting up" : "Waking up the server…"}</span>
            {!isError && (
              <span className="font-mono text-[11px] text-lens/90 tabular-nums">
                {elapsedSec}s / ~50s
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-white/55">
            Free server hosting pauses after 15 minutes of inactivity, so starting up can take up to 50 seconds.
          </p>
          {!isError && (
            <progress
              aria-label="Waiting for server to start"
              className="mt-2.5 block h-1 w-full overflow-hidden rounded-full bg-white/10 [&::-moz-progress-bar]:bg-lens [&::-webkit-progress-bar]:bg-transparent [&::-webkit-progress-value]:bg-lens"
            />
          )}
          {isError && onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-xs font-medium text-white transition-colors hover:border-white/30"
            >
              <RefreshCw size={12} aria-hidden="true" /> Check again
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
