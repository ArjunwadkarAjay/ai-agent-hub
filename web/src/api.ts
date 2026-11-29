/** Base URL of the hub backend. Same origin when served by the hub; override with VITE_HUB_URL for standalone hosting. */
export const HUB_URL: string = (import.meta.env.VITE_HUB_URL as string | undefined)?.replace(/\/$/, "") ?? window.location.origin;

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`${HUB_URL}${path}`, {
    method: opts.method ?? (opts.body !== undefined ? "POST" : "GET"),
    credentials: "include",
    headers: opts.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, json?.error?.code ?? "error", json?.error?.message ?? res.statusText);
  return json as T;
}

export type Scope = "skills:read" | "tools:basic" | "a2a:basic" | "ai:invoke";
export const SCOPE_INFO: Record<Scope, { label: string; desc: string; free: boolean }> = {
  "skills:read": { label: "Skills", desc: "Read skill catalog and instructions (MCP prompts/resources, REST, A2A)", free: true },
  "tools:basic": { label: "Basic tools", desc: "Deterministic MCP/REST tools (regex, JSON, hash, semver, …) and /mcp access", free: true },
  "a2a:basic": { label: "A2A", desc: "Talk to the hub agent over A2A (skills & tools commands)", free: true },
  "ai:invoke": { label: "AI agent", desc: "LLM-backed features (ask_agent, A2A free text). Needs admin approval", free: false },
};
export const PROVIDERS = ["anthropic", "openai", "gemini"] as const;
export type Provider = (typeof PROVIDERS)[number];
export const PROVIDER_LABEL: Record<Provider, string> = { anthropic: "Anthropic", openai: "OpenAI (or compatible)", gemini: "Google Gemini" };

export interface User {
  id: string;
  email: string;
  name: string;
  role: "user" | "admin";
  status: "active" | "suspended";
  scopes: Scope[];
  aiCredits: number;
  createdAt: string;
}
export interface ApiKey {
  id: string;
  name: string;
  prefix: string;
  scopes: Scope[];
  createdAt: string;
  lastUsedAt: string | null;
  expiresAt: string | null;
  revokedAt: string | null;
  userId: string;
}
export interface AccessRequest {
  id: string;
  userId: string;
  userEmail?: string;
  kind: "scope" | "credits";
  scope: Scope | null;
  creditsRequested: number | null;
  reason: string;
  status: "pending" | "approved" | "denied";
  note: string | null;
  createdAt: string;
  decidedAt: string | null;
}
export interface ProviderKey {
  provider: Provider;
  last4: string;
  baseUrl: string | null;
  model: string | null;
  createdAt: string;
}
