import { Router } from "express";
import { MongoServerError } from "mongodb";
import { z } from "zod";
import type { AppContext } from "../context.js";
import { hashPassword, verifyAgainstDummy, verifyPassword } from "../lib/crypto.js";
import { HttpError, badRequest, unauthorized } from "../lib/errors.js";
import { endSession, requireAuth, startSession } from "../middleware/auth.js";
import { limitersFor } from "../middleware/security.js";
import { deleteAccountData } from "../services/documents.js";

const email = z.string().trim().toLowerCase().pipe(z.email().max(254));
const Signup = z.object({
  name: z.string().trim().min(1, "Please enter your name").max(80),
  email,
  password: z.string().min(8, "Use at least 8 characters").max(128),
});
const Login = z.object({ email, password: z.string().min(1).max(128) });

const publicUser = (u: { _id: unknown; name: string; email: string }) => ({ id: String(u._id), name: u.name, email: u.email });

export function authRouter(ctx: AppContext): Router {
  const r = Router();
  const authLimiter = limitersFor(ctx).auth;

  r.post("/signup", authLimiter, async (req, res) => {
    const body = Signup.parse(req.body);
    const user = { name: body.name, email: body.email, passwordHash: await hashPassword(body.password), createdAt: new Date() };
    let id;
    try {
      id = (await ctx.db.users.insertOne(user as never)).insertedId;
    } catch (e) {
      if (e instanceof MongoServerError && e.code === 11000) throw new HttpError(409, "email_taken", "An account with this email already exists. Try logging in.");
      throw e;
    }
    await startSession(ctx, res, id);
    res.status(201).json({ user: publicUser({ _id: id, ...user }) });
  });

  r.post("/login", authLimiter, async (req, res) => {
    const body = Login.parse(req.body);
    const user = await ctx.db.users.findOne({ email: body.email });
    if (!user) {
      await verifyAgainstDummy(body.password);
      throw unauthorized("Incorrect email or password.");
    }
    if (!(await verifyPassword(body.password, user.passwordHash))) throw unauthorized("Incorrect email or password.");
    await startSession(ctx, res, user._id);
    res.json({ user: publicUser(user) });
  });

  r.post("/logout", async (req, res) => {
    await endSession(ctx, req, res);
    res.json({ ok: true });
  });

  r.get("/me", requireAuth(ctx), (req, res) => {
    const u = req.user!;
    res.json({ user: { id: u.id.toHexString(), name: u.name, email: u.email } });
  });

  /** Permanently deletes the account and everything in it: documents, files, chunks, embeddings, sessions. */
  r.delete("/account", requireAuth(ctx), authLimiter, async (req, res) => {
    const { password } = z.object({ password: z.string().min(1).max(128) }).parse(req.body);
    const user = await ctx.db.users.findOne({ _id: req.user!.id });
    if (!user || !(await verifyPassword(password, user.passwordHash))) throw badRequest("Password is incorrect.", "bad_password");
    await deleteAccountData(ctx, user._id);
    await endSession(ctx, req, res);
    res.json({ ok: true });
  });

  return r;
}
