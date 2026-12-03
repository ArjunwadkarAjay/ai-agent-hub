import Anthropic from "@anthropic-ai/sdk";
import { DEFAULT_MODELS, type CompletionRequest, type LLMProvider, type ProviderCredentials } from "./provider.js";

export const anthropicProvider: LLMProvider = {
  name: "anthropic",
  async complete(req: CompletionRequest, creds: ProviderCredentials) {
    const client = new Anthropic({ apiKey: creds.apiKey, ...(creds.baseUrl ? { baseURL: creds.baseUrl } : {}) });
    const model = req.model ?? creds.model ?? DEFAULT_MODELS.anthropic;
    const response = await client.messages.create({
      model,
      max_tokens: req.maxTokens ?? 16000,
      ...(req.system ? { system: req.system } : {}),
      messages: [{ role: "user", content: req.prompt }],
    });
    if (response.stop_reason === "refusal") {
      throw new Error("The model declined this request.");
    }
    const text = response.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("\n");
    return {
      text,
      provider: "anthropic",
      model: response.model,
      usage: { inputTokens: response.usage.input_tokens, outputTokens: response.usage.output_tokens },
      stopReason: response.stop_reason ?? undefined,
    };
  },
};
