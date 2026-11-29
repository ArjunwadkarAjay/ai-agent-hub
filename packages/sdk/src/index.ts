/**
 * @hub/sdk — minimal client for ai-agent-hub (work in progress).
 *
 * Covers the REST surface (skills, tools, ask) and a raw A2A JSON-RPC `sendMessage`.
 * For full MCP/A2A features use the official SDKs:
 *   - MCP:  @modelcontextprotocol/sdk  (StreamableHTTPClientTransport -> `${baseUrl}/mcp`)
 *   - A2A:  @a2a-js/sdk/client          (ClientFactory -> `${baseUrl}/.well-known/agent-card.json`)
 */
export interface HubClientOptions {
  baseUrl: string;
  apiKey: string;
  fetch?: typeof fetch;
}

export interface SkillSummary {
  name: string;
  description: string;
  tags: string[];
}

export class HubError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export class HubClient {
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;

  constructor(private readonly opts: HubClientOptions) {
    this.baseUrl = opts.baseUrl.replace(/\/$/, "");
    this.fetchImpl = opts.fetch ?? fetch;
  }

  get mcpUrl() {
    return `${this.baseUrl}/mcp`;
  }
  get a2aUrl() {
    return `${this.baseUrl}/a2a`;
  }
  get agentCardUrl() {
    return `${this.baseUrl}/.well-known/agent-card.json`;
  }

  private async req<T>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await this.fetchImpl(`${this.baseUrl}${path}`, {
      method,
      headers: { Authorization: `Bearer ${this.opts.apiKey}`, ...(body !== undefined ? { "Content-Type": "application/json" } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const json = (await res.json().catch(() => ({}))) as any;
    if (!res.ok) throw new HubError(res.status, json?.error?.code ?? "error", json?.error?.message ?? res.statusText);
    return json as T;
  }

  listSkills() {
    return this.req<{ skills: SkillSummary[] }>("GET", "/api/skills").then((r) => r.skills);
  }
  getSkill(name: string) {
    return this.req<{ skill: SkillSummary & { body: string; raw: string } }>("GET", `/api/skills/${encodeURIComponent(name)}`).then((r) => r.skill);
  }
  listTools() {
    return this.req<{ tools: { name: string; description: string; scope: string; inputSchema?: unknown }[] }>("GET", "/api/tools").then((r) => r.tools);
  }
  callTool<T = unknown>(name: string, args: Record<string, unknown> = {}) {
    return this.req<{ result: T }>("POST", `/api/tools/${encodeURIComponent(name)}`, args).then((r) => r.result);
  }
  /** Requires ai:invoke. */
  ask(prompt: string, opts: { skill?: string; provider?: "anthropic" | "openai" | "gemini"; model?: string } = {}) {
    return this.req<{ text: string; provider: string; model: string; keySource: string }>("POST", "/api/ask", { prompt, ...opts });
  }

  /** Send a text message to the hub's A2A agent (JSON-RPC, protocol v1.0). Returns the agent's text reply. */
  async sendA2A(text: string): Promise<string> {
    const res = await this.fetchImpl(this.a2aUrl, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.opts.apiKey}`, "Content-Type": "application/json", "A2A-Version": "1.0" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: Date.now(),
        method: "SendMessage",
        params: { message: { messageId: crypto.randomUUID(), role: "ROLE_USER", parts: [{ text }] } },
      }),
    });
    const json = (await res.json()) as any;
    if (json.error) throw new HubError(res.status, String(json.error.code), json.error.message);
    const msg = json.result?.message ?? json.result;
    return (msg?.parts ?? []).map((p: any) => p.text).filter(Boolean).join("\n");
  }
}
