import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import type { AppContext } from "../context.js";
import { HttpError, badRequest } from "../lib/errors.js";
import { requireAuth } from "../middleware/auth.js";
import { limitersFor } from "../middleware/security.js";
import { createDocument, deleteDocument, getOwnedDocument, listDocuments, toApiDoc } from "../services/documents.js";

const MIME = { pdf: "application/pdf", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", txt: "text/plain; charset=utf-8" } as const;

export function documentsRouter(ctx: AppContext): Router {
  const r = Router();
  const uploadLimiter = limitersFor(ctx).upload;
  r.use(requireAuth(ctx));

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: ctx.config.MAX_UPLOAD_MB * 1024 * 1024, files: 1, fields: 4, fieldSize: 256 },
  });

  r.get("/", async (req, res) => {
    res.json({ documents: await listDocuments(ctx, req.user!.id) });
  });

  r.post("/", uploadLimiter, upload.single("file"), async (req, res) => {
    if (!req.file) throw badRequest("Choose a file to upload.");
    const replaces = z.string().max(24).optional().parse(req.body?.replaces);
    const result = await createDocument(ctx, req.user!.id, req.file, replaces || undefined);
    res.status(result.duplicate ? 200 : 202).json(result);
  });

  r.get("/:id", async (req, res) => {
    res.json({ document: toApiDoc(await getOwnedDocument(ctx, req.user!.id, String(req.params.id))) });
  });

  /** The original file, so a user can check a citation against the real thing. Always a download, never rendered inline. */
  r.get("/:id/file", async (req, res) => {
    const doc = await getOwnedDocument(ctx, req.user!.id, String(req.params.id));
    res.setHeader("Content-Type", MIME[doc.kind]);
    res.setHeader("Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(doc.name)}`);
    res.setHeader("Cache-Control", "private, no-store");
    const stream = ctx.db.bucket.openDownloadStream(doc.fileId);
    stream.on("error", () => {
      if (!res.headersSent) res.status(404).json({ error: { code: "not_found", message: "File not found." } });
      else res.destroy();
    });
    stream.pipe(res);
  });

  r.delete("/:id", async (req, res) => {
    const deletedIds = await deleteDocument(ctx, req.user!.id, String(req.params.id));
    res.json({ deletedIds });
  });

  r.use((err: unknown, _req: unknown, _res: unknown, next: (e?: unknown) => void) => {
    if (err instanceof multer.MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") return next(new HttpError(413, "too_large", `That file is larger than ${ctx.config.MAX_UPLOAD_MB} MB.`));
      return next(badRequest("Upload could not be processed."));
    }
    next(err);
  });

  return r;
}
