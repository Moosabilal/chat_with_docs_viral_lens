import Anthropic from "@anthropic-ai/sdk";
import {
  LlmUnavailableError,
  SUBMIT_ANSWER_TOOL,
  parseRawAnswer,
  type LlmClient,
  type LlmRequest,
  type RawAnswer,
} from "./index.js";
import { SYSTEM_PROMPT, buildUserMessage } from "./prompt.js";

const TOOL: Anthropic.Tool = {
  name: SUBMIT_ANSWER_TOOL.name,
  description: SUBMIT_ANSWER_TOOL.description,
  input_schema: SUBMIT_ANSWER_TOOL.parameters,
};

export class AnthropicLlm implements LlmClient {
  private readonly client: Anthropic;

  constructor(
    apiKey: string,
    private readonly model: string,
  ) {
    this.client = new Anthropic({ apiKey, timeout: 60_000, maxRetries: 2 });
  }

  async answer(req: LlmRequest): Promise<RawAnswer> {
    let res: Anthropic.Message;
    try {
      res = await this.client.messages.create({
        model: this.model,
        max_tokens: 1500,
        system: SYSTEM_PROMPT,
        tools: [TOOL],
        // Forcing the tool means the model can only ever return our schema: no free-form text channel.
        tool_choice: { type: "tool", name: TOOL.name },
        messages: [{ role: "user", content: buildUserMessage(req) }],
      });
    } catch (e) {
      const status = (e as { status?: number }).status;
      console.error(`[llm] request failed (status ${status ?? "n/a"}): ${(e as Error).message}`);
      throw new LlmUnavailableError(status === 401 ? "invalid_api_key" : "unavailable");
    }
    const block = res.content.find((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
    return parseRawAnswer(block?.input);
  }
}
