import type { CookieOptions, NextFunction, Request, RequestHandler, Response } from "express";
import { ObjectId } from "mongodb";
import type { AppContext } from "../context.js";
import { newToken, sha256Hex } from "../lib/crypto.js";
import { unauthorized } from "../lib/errors.js";

export const SESSION_COOKIE = "vl_session";

export interface AuthUser {
  id: ObjectId;
  email: string;
  name: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function cookieOptions(ctx: AppContext): CookieOptions {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: ctx.config.COOKIE_SECURE,
    path: "/",
    maxAge: ctx.config.SESSION_DAYS * 24 * 60 * 60 * 1000,
  };
}

/** Sessions are random tokens stored (hashed) in MongoDB, so logging out or deleting an account revokes them for real. */
export async function startSession(ctx: AppContext, res: Response, userId: ObjectId): Promise<void> {
  const token = newToken();
  const now = new Date();
  await ctx.db.sessions.insertOne({
    _id: new ObjectId(),
    tokenHash: sha256Hex(token),
    userId,
    createdAt: now,
    expiresAt: new Date(now.getTime() + ctx.config.SESSION_DAYS * 24 * 60 * 60 * 1000),
  });
  res.cookie(SESSION_COOKIE, token, cookieOptions(ctx));
}

export async function endSession(ctx: AppContext, req: Request, res: Response): Promise<void> {
  const token = req.cookies?.[SESSION_COOKIE] as string | undefined;
  if (token) await ctx.db.sessions.deleteOne({ tokenHash: sha256Hex(token) });
  const { maxAge: _m, ...rest } = cookieOptions(ctx);
  res.clearCookie(SESSION_COOKIE, rest);
}

export function requireAuth(ctx: AppContext): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const token = req.cookies?.[SESSION_COOKIE] as string | undefined;
      if (!token || typeof token !== "string") throw unauthorized();
      const session = await ctx.db.sessions.findOne({ tokenHash: sha256Hex(token) });
      if (!session || session.expiresAt.getTime() < Date.now()) throw unauthorized("Your session has expired. Please log in again.");
      const user = await ctx.db.users.findOne({ _id: session.userId });
      if (!user) throw unauthorized();
      req.user = { id: user._id, email: user.email, name: user.name };
      next();
    } catch (e) {
      next(e);
    }
  };
}
