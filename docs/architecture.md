# Architecture

```
                ┌──────────────── apps/server (Express) ────────────────┐
 IDE / CLI ───► │ /mcp   McpServer per request (stateless Streamable HTTP)│
 (MCP)          │          tools/prompts/resources filtered by key scopes │
                │                                                       │
 Agents   ───►  │ /a2a   @a2a-js/sdk DefaultRequestHandler + HubAgentExecutor
 (A2A)          │ /.well-known/agent-card.json (public)                 │
                │                                                       │
 Browser  ───►  │ /api   auth · account · admin · catalog · tools · ask │
                │ /      web/dist (React)                               │
                └───────┬───────────────┬───────────────┬───────────────┘
                        │               │               │
                 packages/core     SQLite or Postgres LLM providers
                 skills + tools    users, keys,      Anthropic / OpenAI /
                 + LLM adapters    requests, usage   Gemini (BYOK or hub)
```

## Request path

1. `identify` middleware resolves a **principal** from `Authorization: Bearer aah_…` / `X-API-Key` (API key) or the `hub_session` cookie (web dashboard).
2. Route guards: `requireScope(scope)` for machine endpoints, `requireSession` for account management, `requireAdmin` for admin.
3. Per-key token-bucket rate limit on `/api`, `/mcp`, `/a2a`.
4. Tools run from `@hub/core` (`runTool` validates args with zod and checks scope). Usage is recorded in `usage_events`.

## MCP

`apps/server/src/mcp.ts` builds a fresh `McpServer` per request with only the tools the caller may use (`toolsForScopes`), plus `ask_agent` when the key has `ai:invoke`. Stateless mode means no session affinity — easy to scale horizontally.

## A2A

`apps/server/src/a2a.ts`. The agent card advertises JSON-RPC interfaces for protocol 1.0 and 0.3 (served by the SDK's compatibility layer). `HubAgentExecutor` is rule-based: `help`, `skills`, `skill <name>`, `tools`, `tool <name> {json}` or a data part `{tool,args}` are deterministic; free text goes to `AiService` when the caller has `ai:invoke`. Replies are single `Message`s (no long-running tasks yet), tasks are kept in memory.

## AI

`apps/server/src/ai.ts` → `AiService.ask()` picks credentials (user BYOK → hub key + credit), prepends the requested skill as system instructions, calls the provider adapter from `packages/core/src/llm`, records tokens/credits, and refunds the credit on provider failure.

## Storage

`apps/server/src/db/index.ts` exposes one async interface with two drivers: **Postgres** (`pg`) when `DATABASE_URL` is set (Vercel + Neon), otherwise **SQLite** (better-sqlite3) for local dev, Docker and tests. Migrations are embedded in `db/migrations.ts` (a SQLite and a Postgres variant per step) and applied at startup; on Postgres an advisory lock serialises concurrent cold starts. Model keys are AES-256-GCM encrypted with a key derived from `HUB_SECRET`; API keys are stored as SHA-256 hashes; passwords use scrypt.
