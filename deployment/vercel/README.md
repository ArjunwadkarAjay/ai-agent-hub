# Deploying to Vercel

The hub runs as **one Vercel project** — the website and the API in a single deployment — built by `deployment/vercel/build.mjs` with the [Build Output API](https://vercel.com/docs/build-output-api):

| Piece | What it is | Output |
|---|---|---|
| **Static site** | the web app (docs, dashboard, admin) | `.vercel/output/static/` |
| **One function** | Express: REST `/api`, MCP `/mcp`, A2A `/a2a`, agent card | `.vercel/output/functions/api.func/` |
| **Routing** | `/api`, `/mcp`, `/a2a`, `/.well-known/*` → function; everything else → static files with an SPA fallback | `.vercel/output/config.json` (written by `build.mjs`) |

Everything lives on **one domain**, so login cookies are first-party by construction and there is no proxy hop.
Data is stored in **Postgres on Neon** (free plan: 1 GB storage, scales to zero).

There are two ways to deploy:

1. **One-click** — for people who fork the repo and just want it running (uses Vercel's Git integration, no GitHub setup).
2. **GitHub Actions** — what this repo uses: tests must pass before every production deploy.

Pick **one** — enabling both would deploy twice per push.

## 1. One-click deploy (for forks)

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FArjunwadkarAjay%2Fai-agent-hub&project-name=ai-agent-hub&repository-name=ai-agent-hub&env=HUB_SECRET%2CADMIN_EMAIL%2CADMIN_PASSWORD&stores=%5B%7B%22type%22%3A%22integration%22%2C%22integrationSlug%22%3A%22neon%22%2C%22productSlug%22%3A%22neon%22%2C%22protocol%22%3A%22storage%22%7D%5D)

The button:

- clones the repo into your GitHub account and creates the Vercel project (connected to Git — every push to `main` deploys automatically);
- asks for **`HUB_SECRET`** (run `openssl rand -base64 32` — keep it stable, it signs logins and encrypts stored model keys), **`ADMIN_EMAIL`** and **`ADMIN_PASSWORD`**;
- provisions a free **Neon** Postgres and injects `DATABASE_URL` for you.

Then open the project URL, log in with your admin credentials, and add a model key under **Admin → Model providers**.

`PUBLIC_URL` is not needed: on Vercel it defaults to the project's production domain. Set it only if you attach a custom domain.

> **Forking?** To deploy *your* fork rather than this repo, change the `repository-url` parameter in the button's link to your own GitHub URL.

## 2. GitHub Actions deploy (this repo)

The workflow (`.github/workflows/ci-cd.yml`) deploys on every push to `main`, after the SQLite and Postgres test jobs pass. One-time setup (~10 minutes): a Vercel account, admin access to this repo, and the Vercel CLI (`npm i -g vercel`).

### 1. Create the project (without Git auto-deploys)

Create it from the CLI so Vercel does **not** also connect the Git repo (otherwise every push would deploy twice: once by Vercel's Git integration, once by CI).

```bash
vercel login
vercel project create ai-agent-hub
```

Use any name. The production URL is `https://<name>.vercel.app`.
If you did import the repo through the dashboard, turn off Git deploys: Project → Settings → Git → disconnect the repository.

### 2. Add a Neon Postgres database

Vercel dashboard → **Storage** (or Marketplace) → **Neon** → Create → free plan → **connect it to the project** (Production; Preview too if you want).
This adds `DATABASE_URL` (pooled connection) automatically. The hub creates its tables on first start.

### 3. Set the environment variables

Vercel → project → Settings → Environment Variables (Production):

| Name | Value |
|---|---|
| `HUB_SECRET` | Output of `openssl rand -base64 32`. **Keep it stable**: it signs logins and encrypts stored model keys. |
| `ADMIN_EMAIL` | Your admin login |
| `ADMIN_PASSWORD` | A strong password (min 8 chars). Change it later from the dashboard if you like. |
| `DATABASE_URL` | Added by the Neon integration in step 2 |
| `PUBLIC_URL` | Optional — defaults to `https://<project>.vercel.app`. Set it for a custom domain. |

Optional: `RATE_LIMIT_PER_MINUTE`, `DEFAULT_MODEL_ANTHROPIC` / `_OPENAI` / `_GEMINI`.

### 4. Collect the IDs for GitHub

```bash
vercel project inspect ai-agent-hub   # shows the project ID (prj_…)
```

The team/org ID is under Vercel → Team Settings → General → **Team ID** (`team_…`); for a personal account use your user ID from Account Settings.
Create a token at Vercel → Account Settings → **Tokens** (scope it to your team).

### 5. Add GitHub secrets and variables

GitHub repo → Settings → Secrets and variables → Actions:

| Kind | Name | Value |
|---|---|---|
| Secret | `VERCEL_TOKEN` | The token from step 4 |
| Secret | `VERCEL_ORG_ID` | `team_…` |
| Secret | `VERCEL_PROJECT_ID` | The project ID (`prj_…`) |
| Variable | `HUB_URL` | Production URL, e.g. `https://ai-agent-hub.vercel.app` (no trailing slash) — used for the post-deploy smoke checks |

### 6. Deploy

Merge to `main` (or re-run the workflow from the Actions tab). The `deploy` job runs only after the SQLite and Postgres test jobs pass, then:

1. `vercel pull` → `vercel build` (runs `deployment/vercel/build.mjs`: site + API function) → `vercel deploy --prebuilt`;
2. smoke-checks `$HUB_URL/api/health`, the site HTML and `/.well-known/agent-card.json`.

If a secret is missing, the job stops at "Check deployment settings" and names it.

### 7. First login

Open the URL, log in with `ADMIN_EMAIL` / `ADMIN_PASSWORD`, then:
- **Admin → Model providers**: add a hub model key if you want to hand out AI credits;
- share the URL — people sign up, get a free key, and connect their tools from **Connect**.

## Deploying by hand (optional)

From the repo root, with `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` exported:

```bash
vercel pull --yes --environment=production
vercel build --prod
vercel deploy --prebuilt --prod
```

## Notes and limits

- **Rate limiting** is in memory per function instance, so on Vercel it's approximate. Use Vercel Firewall rules if you need hard limits.
- **A2A tasks** are kept in memory; the hub's agent replies with single messages, so nothing is lost between instances.
- **MCP** uses the stateless Streamable HTTP transport with JSON responses, which suits serverless.
- **Cold starts** run migrations once per instance (guarded by a Postgres advisory lock).
- The server bundle is built with esbuild into one file; `better-sqlite3` is excluded because Vercel always uses Postgres.
- Local development and tests still use SQLite unless `DATABASE_URL` is set.
