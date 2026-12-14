import { z } from "zod";
import type { Config } from "../../config.js";

export interface PromptSource {
  n: number;
  document: string;
  version: number;
  page: number;
  kind: "text" | "table";
  flagged: boolean;
  text: string;
}

export interface LlmRequest {
  question: string;
  history: { role: "user" | "assistant"; content: string }[];
  sources: PromptSource[];
  /** Set on the second attempt: why the previous answer was rejected by the verifier. */
  feedback?: string;
}

export interface RawAnswer {
  answerable: boolean;
  answer: string;
  citations: { n: number; quote: string }[];
}

export interface LlmClient {
  answer(req: LlmRequest): Promise<RawAnswer>;
}

/** The model returned something that is not the structured answer we asked for. */
export class LlmFormatError extends Error {}
/** The answering provider is unreachable or rejected us (bad key, quota...). */
export class LlmUnavailableError extends Error {}

export const SUBMIT_ANSWER_TOOL = {
  name: "submit_answer",
  description: "Submit the final answer to the user's question, grounded in the provided sources.",
  parameters: {
    type: "object" as const,
    properties: {
      answerable: { type: "boolean" as const, description: "True only if the sources support at least part of an answer." },
      answer: { type: "string" as const, description: "The answer, every sentence ending with [n] markers. Empty if not answerable." },
      citations: {
        type: "array" as const,
        description: "One entry per marker used in the answer.",
        items: {
          type: "object" as const,
          properties: {
            n: { type: "integer" as const, description: "The source number used in the marker." },
            quote: { type: "string" as const, description: "Text copied exactly from that source that supports the claim." },
          },
          required: ["n", "quote"],
        },
      },
    },
    required: ["answerable", "answer", "citations"],
  },
};

const OutputSchema = z.object({
  answerable: z.boolean(),
  answer: z.string(),
  citations: z.array(z.object({ n: z.number().int(), quote: z.string() })),
});

export function parseRawAnswer(input: unknown): RawAnswer {
  const parsed = OutputSchema.safeParse(input);
  if (!parsed.success) throw new LlmFormatError("Model did not return a valid structured answer.");
  return parsed.data;
}

export async function createLlm(config: Config): Promise<LlmClient> {
  if (config.LLM_PROVIDER === "gemini") {
    const { GeminiLlm } = await import("./gemini.js");
    return new GeminiLlm(config.GEMINI_API_KEY!, config.GEMINI_MODEL);
  }
  const { AnthropicLlm } = await import("./anthropic.js");
  return new AnthropicLlm(config.ANTHROPIC_API_KEY!, config.ANTHROPIC_MODEL);
}
