# ai-agent-hub

Self-hosted AI agent hub exposing **A2A**, **MCP**, and reusable **Skills** for IDEs, coding CLIs, and autonomous agents.

- **`/mcp`** — MCP server (Streamable HTTP) with deterministic coding tools, skills as prompts and `skill://` resources.
- **`/a2a`** — Agent2Agent JSON-RPC endpoint (protocol v1.0, v0.3 compatible) with a public agent card at `/.well-known/agent-card.json`.
- **Skills** — `skills/<name>/SKILL.md` files (Agent Skills format) served to every client.
- **Accounts & scoped API keys** — sign up, get a free-tier key instantly; AI features need **admin approval**, using your **own model key** (Anthropic / OpenAI-compatible / Gemini) or **hub AI credits** granted by an admin.
- **Web app** (`web/`) — docs, per-tool setup guides (Claude Code, Claude Desktop, Gemini CLI, Codex, VS Code Copilot, Copilot CLI, Cursor, Windsurf, Cline…), user dashboard and admin console. Served by the backend at `/`.

## Quickstart

```bash
npm install
npm run build
HUB_SECRET=$(openssl rand -base64 32) ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='change-me-please' npm start
# → http://localhost:8787
```

Or with Docker:

```bash
cp .env.example .env   # fill in HUB_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD, PUBLIC_URL
docker compose up -d --build
```

Connect Claude Code (any MCP client works the same way — URL + bearer header):

```bash
claude mcp add --transport http ai-agent-hub http://localhost:8787/mcp \
  --header "Authorization: Bearer aah_your_key"
```

## Repository layout

```
skills/            SKILL.md skills (add a folder to add a skill)
packages/core      @hub/core — skill registry, deterministic tools (zod), LLM provider adapters
packages/sdk       @hub/sdk  — thin client (REST + A2A), starting point for public SDKs (WIP)
apps/server        @hub/server — Express: REST /api, MCP /mcp, A2A /a2a, auth, SQLite, serves web/dist
web/               @hub/web — Vite + React site (docs, setup guides, dashboard, admin)
docs/              architecture, access control, extending
```

## Access model

| Scope | Grants | How |
|---|---|---|
| `skills:read` | skill catalog & content | automatic |
| `tools:basic` | deterministic MCP/REST tools, `/mcp` | automatic |
| `a2a:basic` | `/a2a` commands (skills, tools) | automatic |
| `ai:invoke` | LLM features (`ask_agent`, `/api/ask`, A2A free text) | admin approval |

Each user can create many keys with different scope subsets and expiries. A key's effective scopes are *key scopes ∩ account scopes*.
AI requests use the user's own provider key first (no credits), then the hub's provider key (1 credit per request).
See [docs/access-control.md](docs/access-control.md).

## Development

```bash
npm run dev        # backend with reload on :8787
npm run dev:web    # website on :5173 (proxies /api, /mcp, /a2a to :8787)
npm test           # core + server tests (MCP and A2A tested with the official client SDKs)
```

Configuration is via environment variables — see [.env.example](.env.example).

## Roadmap

See [docs/roadmap.md](docs/roadmap.md): published TS/Python SDKs, OAuth for MCP clients, more tools and skills, persistent A2A task store, streaming AI responses.
