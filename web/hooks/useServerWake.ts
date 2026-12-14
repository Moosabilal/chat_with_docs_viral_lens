"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { waitForServer } from "@/lib/api";

export type ServerWakeStatus = "checking" | "waking" | "ready" | "error";

/**
 * Starts waking the backend via /api/health and surfaces a "waking" state if
 * the server takes longer than `delayMs` (e.g. Render free tier ~50s cold start).
 */
export function useServerWake({ autoStart = true, delayMs = 1500 }: { autoStart?: boolean; delayMs?: number } = {}) {
  const [status, setStatus] = useState<ServerWakeStatus>(autoStart ? "checking" : "ready");
  const [elapsedSec, setElapsedSec] = useState(0);
  const promiseRef = useRef<Promise<boolean> | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const start = useCallback(() => {
    if (promiseRef.current) return promiseRef.current;

    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;

    const startedAt = Date.now();
    setStatus("checking");
    setElapsedSec(0);

    const showTimer = setTimeout(() => {
      if (!ac.signal.aborted) setStatus("waking");
    }, delayMs);

    const tickTimer = setInterval(() => {
      if (!ac.signal.aborted) setElapsedSec(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);

    const p = waitForServer({ signal: ac.signal }).then((ok) => {
      clearTimeout(showTimer);
      clearInterval(tickTimer);
      if (!ac.signal.aborted) {
        setStatus(ok ? "ready" : "error");
      }
      if (!ok) promiseRef.current = null;
      return ok;
    });

    promiseRef.current = p;
    return p;
  }, [delayMs]);

  const retry = useCallback(() => {
    promiseRef.current = null;
    return start();
  }, [start]);

  useEffect(() => {
    if (!autoStart) return;
    void start();
    return () => {
      abortRef.current?.abort();
      promiseRef.current = null;
    };
  }, [autoStart, start]);

  return { status, elapsedSec, start, retry };
}
