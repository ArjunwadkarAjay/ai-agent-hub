# Deploying to Vercel

The hub runs as **two Vercel projects**, deployed by GitHub Actions (`.github/workflows/ci-cd.yml`) on every push to `main`, after all tests pass:

| Project | What it serves | Config |
|---|---|---|
| **server** | REST `/api`, MCP `/mcp`, A2A `/a2a`, agent card (one Node.js function) | `deployment/vercel/server/vercel.json` + `build.mjs` |
| **web** | The website, and a proxy: `/api`, `/mcp`, `/a2a`, `/.well-known` are rewritten to the server project | `deployment/vercel/web/vercel.json` |

Users and coding tools only ever use the **web** domain (e.g. `https://ai-agent-hub.vercel.app/mcp`), so login cookies stay first-party.
Accounts, keys and approvals are stored in **Postgres on Neon** (free plan: 1 GB storage, scales to zero, never pauses the project).

## One-time setup (about 15 minutes)

You need: a Vercel account, admin access to this GitHub repo, and the Vercel CLI (`npm i -g vercel`).

### 1. Create the two projects (without Git auto-deploys)

Create them from the CLI so Vercel does **not** also connect the Git repo (otherwise every push would deploy twice: once by Vercel's Git integration, once by CI).

```bash
vercel login
vercel project create ai-agent-hub-server
vercel project create ai-agent-hub
```

Use any names you like. Each project's production URL is `https://<name>.vercel.app` (or a custom domain you add later).
If you did import the repo through the dashboard, turn off Git deploys: Project → Settings → Git → disconnect the repository.

### 2. Add a Neon Postgres database to the server project

Vercel dashboard → **Storage** (or Marketplace) → **Neon** → Create → free plan → **connect it to the server project** (Production; Preview too if you want).
This adds `DATABASE_URL` (pooled connection) to the project automatically. The hub creates its tables on first start.

### 3. Set the server project's environment variables

Vercel → server project → Settings → Environment Variables (Production):

| Name | Value |
|---|---|
| `HUB_SECRET` | Output of `openssl rand -base64 32`. **Keep it stable**: it signs logins and encrypts stored model keys. |
| `PUBLIC_URL` | The **web** project URL, e.g. `https://ai-agent-hub.vercel.app` (used in the agent card and setup snippets) |
| `ADMIN_EMAIL` | Your admin login |
| `ADMIN_PASSWORD` | A strong password (min 8 chars). Change it later from the dashboard if you like. |
| `DATABASE_URL` | Added by the Neon integration in step 2 |

Optional: `RATE_LIMIT_PER_MINUTE`, `DEFAULT_MODEL_ANTHROPIC` / `_OPENAI` / `_GEMINI`. The web project needs no variables.

### 4. Collect the IDs for GitHub

```bash
vercel project inspect ai-agent-hub-server   # shows the project ID (prj_…)
vercel project inspect ai-agent-hub
```

The team/org ID is under Vercel → Team Settings → General → **Team ID** (`team_…`); for a personal account use your user ID from Account Settings.
Create a token at Vercel → Account Settings → **Tokens** (scope it to your team).

### 5. Add GitHub secrets and variables

GitHub repo → Settings → Secrets and variables → Actions:

| Kind | Name | Value |
|---|---|---|
| Secret | `VERCEL_TOKEN` | The token from step 4 |
| Secret | `VERCEL_ORG_ID` | `team_…` |
| Secret | `VERCEL_PROJECT_ID_SERVER` | Server project ID (`prj_…`) |
| Secret | `VERCEL_PROJECT_ID_WEB` | Web project ID (`prj_…`) |
| Variable | `HUB_SERVER_URL` | Server production URL, e.g. `https://ai-agent-hub-server.vercel.app` (no trailing slash) |
| Variable | `HUB_WEB_URL` | Web production URL, e.g. `https://ai-agent-hub.vercel.app` (enables the post-deploy smoke check) |

### 6. Deploy

Merge to `main` (or re-run the workflow from the Actions tab). The `deploy` job runs only after the SQLite and Postgres test jobs pass, then:

1. builds and deploys the server, waits for `HUB_SERVER_URL/api/health`;
2. fills the server URL into the web rewrites, builds and deploys the web site;
3. checks `HUB_WEB_URL/api/health` through the proxy.

If a secret is missing, the job stops at "Check deployment settings" and names it.

### 7. First login

Open the web URL, log in with `ADMIN_EMAIL` / `ADMIN_PASSWORD`, then:
- **Admin → Model providers**: add a hub model key if you want to hand out AI credits;
- share the web URL — people sign up, get a free key, and connect their tools from **Connect**.

## Deploying by hand (optional)

From the repo root, with `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` exported for the project you're deploying:

```bash
# server
vercel pull --yes --environment=production
vercel build --prod --local-config deployment/vercel/server/vercel.json
vercel deploy --prebuilt --prod --local-config deployment/vercel/server/vercel.json

# web (switch VERCEL_PROJECT_ID to the web project first)
rm -rf .vercel && vercel pull --yes --environment=production
HUB_SERVER_URL=https://ai-agent-hub-server.vercel.app node deployment/vercel/render-web-config.mjs .vercel/web.vercel.json
vercel build --prod --local-config .vercel/web.vercel.json
vercel deploy --prebuilt --prod --local-config .vercel/web.vercel.json
```

## Notes and limits

- **Rate limiting** is in memory per function instance, so on Vercel it's approximate. Use Vercel Firewall rules if you need hard limits.
- **A2A tasks** are kept in memory; the hub's agent replies with single messages, so nothing is lost between instances.
- **MCP** uses the stateless Streamable HTTP transport with JSON responses, which suits serverless.
- **Cold starts** run migrations once per instance (guarded by a Postgres advisory lock).
- The server bundle is built with esbuild into one file; `better-sqlite3` is excluded because Vercel always uses Postgres.
- Local development, Docker and tests still use SQLite unless `DATABASE_URL` is set.
