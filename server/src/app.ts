import cookieParser from "cookie-parser";
import cors from "cors";
import express, { type ErrorRequestHandler } from "express";
import helmet from "helmet";
import { ZodError } from "zod";
import type { AppContext } from "./context.js";
import { HttpError } from "./lib/errors.js";
import { originCheck } from "./middleware/security.js";
import { authRouter } from "./routes/auth.js";
import { chatRouter } from "./routes/chat.js";
import { documentsRouter } from "./routes/documents.js";

export function createApp(ctx: AppContext): express.Express {
  const app = express();
  app.disable("x-powered-by");
  if (ctx.config.TRUST_PROXY > 0) app.set("trust proxy", ctx.config.TRUST_PROXY);

  app.use(helmet());
  app.use(cors({ origin: ctx.config.frontendOrigins, credentials: true }));
  app.use((req, res, next) => {
    // Request log: method, path and status only. Never bodies, questions or document text.
    const start = Date.now();
    res.on("finish", () => {
      if (ctx.config.NODE_ENV !== "test") console.log(`${req.method} ${req.path} ${res.statusCode} ${Date.now() - start}ms`);
    });
    next();
  });
  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());
  app.use("/api", originCheck(ctx));

  app.get("/api/health", (_req, res) => res.json({ ok: true }));
  app.use("/api/auth", authRouter(ctx));
  app.use("/api/documents", documentsRouter(ctx));
  app.use("/api/chat", chatRouter(ctx));

  app.use("/api", (_req, res) => res.status(404).json({ error: { code: "not_found", message: "Not found." } }));

  const onError: ErrorRequestHandler = (err, _req, res, _next) => {
    if (err instanceof HttpError) {
      res.status(err.status).json({ error: { code: err.code, message: err.message } });
      return;
    }
    if (err instanceof ZodError) {
      const message = err.issues[0]?.message ?? "Invalid request.";
      res.status(400).json({ error: { code: "invalid_request", message } });
      return;
    }
    if (err instanceof SyntaxError && "body" in err) {
      res.status(400).json({ error: { code: "invalid_json", message: "Invalid JSON." } });
      return;
    }
    console.error("[error]", (err as Error)?.message ?? err);
    res.status(500).json({ error: { code: "internal", message: "Something went wrong. Please try again." } });
  };
  app.use(onError);
  return app;
}
