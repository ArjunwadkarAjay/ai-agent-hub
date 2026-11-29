export const PROVIDERS = ["anthropic", "openai", "gemini"] as const;
export type ProviderName = (typeof PROVIDERS)[number];

export interface CompletionRequest {
  system?: string;
  prompt: string;
  model?: string;
  maxTokens?: number;
}

export interface CompletionResult {
  text: string;
  provider: ProviderName;
  model: string;
  usage: { inputTokens: number; outputTokens: number };
  stopReason?: string;
}

/** Credentials used for one call (resolved per user: BYOK or hub key). */
export interface ProviderCredentials {
  provider: ProviderName;
  apiKey: string;
  /** Optional base URL (OpenAI-compatible endpoints like OpenRouter / Ollama / vLLM). */
  baseUrl?: string;
  /** Optional default model for this credential. */
  model?: string;
}

export interface LLMProvider {
  readonly name: ProviderName;
  complete(req: CompletionRequest, creds: ProviderCredentials): Promise<CompletionResult>;
}

export const DEFAULT_MODELS: Record<ProviderName, string> = {
  anthropic: process.env.DEFAULT_MODEL_ANTHROPIC ?? "claude-opus-5-5",
  openai: process.env.DEFAULT_MODEL_OPENAI ?? "gpt-5-mini",
  gemini: process.env.DEFAULT_MODEL_GEMINI ?? "gemini-2.5-flash",
};
