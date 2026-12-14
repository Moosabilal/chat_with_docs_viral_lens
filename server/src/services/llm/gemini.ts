import {
  LlmUnavailableError,
  SUBMIT_ANSWER_TOOL,
  parseRawAnswer,
  type LlmClient,
  type LlmRequest,
  type RawAnswer,
} from "./index.js";
import { SYSTEM_PROMPT, buildUserMessage } from "./prompt.js";

const BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models";

interface GeminiPart {
  functionCall?: { name?: string; args?: unknown };
}

interface GeminiResponse {
  candidates?: Array<{
    content?: {
      parts?: GeminiPart[];
    };
  }>;
}

export class GeminiLlm implements LlmClient {
  constructor(
    private readonly apiKey: string,
    private readonly model: string,
  ) {}

  async answer(req: LlmRequest): Promise<RawAnswer> {
    const url = `${BASE_URL}/${encodeURIComponent(this.model)}:generateContent`;
    let res: Response;
    try {
      res = await fetch(url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-goog-api-key": this.apiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents: [{ role: "user", parts: [{ text: buildUserMessage(req) }] }],
          tools: [{ functionDeclarations: [SUBMIT_ANSWER_TOOL] }],
          // Force submit_answer so the model only returns our structured schema.
          toolConfig: {
            functionCallingConfig: {
              mode: "ANY",
              allowedFunctionNames: [SUBMIT_ANSWER_TOOL.name],
            },
          },
          generationConfig: {
            // Includes thinking tokens on Gemini 3+ models, so leave headroom above the answer itself.
            maxOutputTokens: 4096,
          },
        }),
        signal: AbortSignal.timeout(60_000),
      });
    } catch (e) {
      console.error(`[llm] request failed (status n/a): ${(e as Error).message}`);
      throw new LlmUnavailableError("unavailable");
    }

    if (!res.ok) {
      const detail = await readErrorMessage(res);
      console.error(`[llm] request failed (status ${res.status}): ${detail}`);
      const invalidKey = res.status === 401 || res.status === 403 || (res.status === 400 && /api[_ ]key/i.test(detail));
      throw new LlmUnavailableError(invalidKey ? "invalid_api_key" : "unavailable");
    }

    const json = (await res.json()) as GeminiResponse;
    const parts = json.candidates?.[0]?.content?.parts ?? [];
    const call = parts.find((p) => p.functionCall?.name === SUBMIT_ANSWER_TOOL.name)?.functionCall ?? parts.find((p) => p.functionCall)?.functionCall;
    return parseRawAnswer(call?.args);
  }
}

async function readErrorMessage(res: Response): Promise<string> {
  try {
    const text = await res.text();
    const parsed = JSON.parse(text) as { error?: { message?: string } };
    return parsed.error?.message || res.statusText || `HTTP ${res.status}`;
  } catch {
    return res.statusText || `HTTP ${res.status}`;
  }
}
