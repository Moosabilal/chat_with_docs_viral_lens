import type { NextFunction, Request, RequestHandler, Response } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import type { AppContext } from "../context.js";
import { forbidden } from "../lib/errors.js";

/**
 * CSRF defence in depth (on top of SameSite=Lax cookies): browsers always send Origin on cross-site POSTs,
 * so a state-changing request from an origin we don't know is refused.
 */
export function originCheck(ctx: AppContext) {
  const allowed = new Set(ctx.config.frontendOrigins);
  return (req: Request, _res: Response, next: NextFunction) => {
    if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
    const origin = req.headers.origin;
    if (origin && !allowed.has(origin.replace(/\/$/, ""))) return next(forbidden("Request origin not allowed."));
    if (req.headers["sec-fetch-site"] === "cross-site" && !origin) return next(forbidden("Cross-site request blocked."));
    next();
  };
}

const message = (text: string) => ({ error: { code: "rate_limited", message: text } });
const perUser = (req: Request) => req.user?.id.toHexString() ?? ipKeyGenerator(req.ip ?? "");

export interface Limiters {
  auth: RequestHandler;
  chat: RequestHandler;
  upload: RequestHandler;
}

const cache = new WeakMap<AppContext, Limiters>();

/** One set of limiters per app instance (each keeps its own counters). Effectively off under test. */
export function limitersFor(ctx: AppContext): Limiters {
  let l = cache.get(ctx);
  if (l) return l;
  const test = ctx.config.NODE_ENV === "test";
  const common = { standardHeaders: "draft-7", legacyHeaders: false } as const;
  l = {
    auth: rateLimit({ ...common, windowMs: 15 * 60_000, limit: test ? 100_000 : 20, message: message("Too many attempts. Try again in a few minutes.") }),
    chat: rateLimit({ ...common, windowMs: 60_000, limit: test ? 100_000 : 20, keyGenerator: perUser, message: message("You're asking questions very quickly. Please wait a moment.") }),
    upload: rateLimit({ ...common, windowMs: 60 * 60_000, limit: test ? 100_000 : 40, keyGenerator: perUser, message: message("Upload limit reached for now. Please try again later.") }),
  };
  cache.set(ctx, l);
  return l;
}
