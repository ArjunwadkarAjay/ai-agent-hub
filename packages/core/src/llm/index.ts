import type { LLMProvider, ProviderName } from "./provider.js";
import { anthropicProvider } from "./anthropic.js";
import { openaiProvider } from "./openai.js";
import { geminiProvider } from "./gemini.js";

export * from "./provider.js";

const registry = new Map<ProviderName, LLMProvider>([
  ["anthropic", anthropicProvider],
  ["openai", openaiProvider],
  ["gemini", geminiProvider],
]);

export function getProvider(name: ProviderName): LLMProvider {
  const p = registry.get(name);
  if (!p) throw new Error(`Unknown provider ${name}`);
  return p;
}

/** Override a provider implementation (used by tests, or to plug in custom backends). */
export function registerProvider(p: LLMProvider): void {
  registry.set(p.name, p);
}
