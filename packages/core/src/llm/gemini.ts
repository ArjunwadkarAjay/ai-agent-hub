import { GoogleGenAI } from "@google/genai";
import { DEFAULT_MODELS, type CompletionRequest, type LLMProvider, type ProviderCredentials } from "./provider.js";

export const geminiProvider: LLMProvider = {
  name: "gemini",
  async complete(req: CompletionRequest, creds: ProviderCredentials) {
    const ai = new GoogleGenAI({ apiKey: creds.apiKey });
    const model = req.model ?? creds.model ?? DEFAULT_MODELS.gemini;
    const res = await ai.models.generateContent({
      model,
      contents: req.prompt,
      config: { ...(req.system ? { systemInstruction: req.system } : {}), maxOutputTokens: req.maxTokens ?? 8000 },
    });
    return {
      text: res.text ?? "",
      provider: "gemini",
      model,
      usage: {
        inputTokens: res.usageMetadata?.promptTokenCount ?? 0,
        outputTokens: res.usageMetadata?.candidatesTokenCount ?? 0,
      },
    };
  },
};
