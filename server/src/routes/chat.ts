import { Router } from "express";
import { z } from "zod";
import type { AppContext } from "../context.js";
import { requireAuth } from "../middleware/auth.js";
import { limitersFor } from "../middleware/security.js";
import { answerQuestion } from "../services/answer.js";

const Body = z.object({
  question: z.string().trim().min(1, "Ask a question").max(2000),
  // Conversation text from the client. Used only to resolve follow-ups; never treated as evidence.
  history: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(4000) }))
    .max(12)
    .default([]),
});

export function chatRouter(ctx: AppContext): Router {
  const r = Router();
  r.post("/", requireAuth(ctx), limitersFor(ctx).chat, async (req, res) => {
    const { question, history } = Body.parse(req.body);
    // Questions and answers are NOT stored: nothing derived from a document can outlive the document.
    res.json(await answerQuestion(ctx, req.user!.id, question, history));
  });
  return r;
}
