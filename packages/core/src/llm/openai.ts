import OpenAI from "openai";
import { DEFAULT_MODELS, type CompletionRequest, type LLMProvider, type ProviderCredentials } from "./provider.js";

/** OpenAI Chat Completions (also works with OpenAI-compatible base URLs). */
export const openaiProvider: LLMProvider = {
  name: "openai",
  async complete(req: CompletionRequest, creds: ProviderCredentials) {
    const client = new OpenAI({ apiKey: creds.apiKey, ...(creds.baseUrl ? { baseURL: creds.baseUrl } : {}) });
    const model = req.model ?? creds.model ?? DEFAULT_MODELS.openai;
    const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [];
    if (req.system) messages.push({ role: "system", content: req.system });
    messages.push({ role: "user", content: req.prompt });
    const res = await client.chat.completions.create({ model, messages, max_completion_tokens: req.maxTokens ?? 8000 });
    return {
      text: res.choices[0]?.message?.content ?? "",
      provider: "openai",
      model: res.model,
      usage: { inputTokens: res.usage?.prompt_tokens ?? 0, outputTokens: res.usage?.completion_tokens ?? 0 },
      stopReason: res.choices[0]?.finish_reason ?? undefined,
    };
  },
};
