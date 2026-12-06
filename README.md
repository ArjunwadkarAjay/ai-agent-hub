# ai-agent-hub

Self-hosted AI agent hub exposing **A2A**, **MCP**, and reusable **Skills** for IDEs, coding CLIs, and autonomous agents.

- **`/mcp`** — MCP server (Streamable HTTP) with deterministic coding tools, skills as prompts and `skill://` resources.
- **`/a2a`** — Agent2Agent JSON-RPC endpoint (protocol v1.0, v0.3 compatible) with a public agent card at `/.well-known/agent-card.json`.
- **Skills** — `skills/<name>/SKILL.md` files (Agent Skills format) served to every client.
- **Accounts & scoped API keys** — sign up, get a free-tier key instantly; AI features need **admin approval**, using your **own model key** (Anthropic / OpenAI-compatible / Gemini) or **hub AI credits** granted by an admin.
- **Web app** (`apps/web/`) — docs, per-tool setup guides (Claude Code, Claude Desktop, Gemini CLI, Codex, VS Code Copilot, Copilot CLI, Cursor, Windsurf, Cline…), user dashboard and admin console. Served by the backend at `/`.

## Quickstart

```bash
npm install
npm run build
HUB_SECRET=$(openssl rand -base64 32) ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='change-me-please' npm start
# → http://localhost:8787
```

Or on **Vercel** — one click for your own instance (project + free Neon Postgres), or via GitHub Actions on every push to `main`:

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FArjunwadkarAjay%2Fai-agent-hub&project-name=ai-agent-hub&repository-name=ai-agent-hub&env=HUB_SECRET%2CADMIN_EMAIL%2CADMIN_PASSWORD&stores=%5B%7B%22type%22%3A%22integration%22%2C%22integrationSlug%22%3A%22neon%22%2C%22productSlug%22%3A%22neon%22%2C%22protocol%22%3A%22storage%22%7D%5D)

The button and the CI setup are documented in [deployment/vercel/README.md](deployment/vercel/README.md).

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
apps/server        @hub/server — Express: REST /api, MCP /mcp, A2A /a2a, auth, SQLite, serves apps/web/dist
apps/web           @hub/web — Vite + React site (docs, setup guides, dashboard, admin)
docs/              architecture, access control, extending
deployment/vercel/ single-project Vercel build script (site + API function) + deploy guide
.github/workflows/ CI (tests on SQLite and Postgres, build) and CD to Vercel on main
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

## Web app: themes and languages

- **Themes**: light / dark / system and seven accent colors (teal by default), picked from the palette icon in the top bar and remembered per browser. Operators can set a different default with `VITE_DEFAULT_ACCENT` (`teal`, `blue`, `green`, `amber`, `rose`, `graphite`, `violet`) at build time.
- **Languages**: English, 简体中文, हिन्दी, Español, Français, العربية (right-to-left), বাংলা, Português (Brasil), Русский, 日本語, Deutsch. The site follows the browser language and can be switched from the language menu. Code, commands, scope names and skill content stay in English.
- Strings live in `apps/web/src/i18n/locales/<code>.json`. `npm run check:i18n -w @hub/web` (part of `npm test`) checks that every language has every key with the same `{placeholders}` and inline code. The non-English translations were machine-drafted and should get a native-speaker review.
- To add a language: copy `en.json` to `<code>.json`, translate it, and add the code to `LOCALES` in `apps/web/src/i18n/index.tsx`.

## Development

```bash
npm run dev        # backend with reload on :8787
npm run dev:web    # website on :5173 (proxies /api, /mcp, /a2a to :8787)
npm test           # i18n check + core + server tests (MCP and A2A tested with the official client SDKs)
DATABASE_URL=postgres://… npm test -w @hub/server   # same server tests against Postgres
```

Configuration is via environment variables — see [apps/server/.env.example](apps/server/.env.example) (server) and [apps/web/.env.example](apps/web/.env.example) (site).

## Roadmap

See [docs/roadmap.md](docs/roadmap.md): published TS/Python SDKs, OAuth for MCP clients, more tools and skills, persistent A2A task store, streaming AI responses.
