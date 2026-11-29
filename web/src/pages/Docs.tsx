import { useState } from "react";
import { Link } from "react-router";
import { CodeBlock, Callout, Tabs, Badge } from "../components/ui";
import { CLIENTS, fill, KEY_PLACEHOLDER } from "../data/clients";
import { useApi, useHubInfo } from "../hooks";
import { SCOPE_INFO, type Scope } from "../api";

export function DocsOverview() {
  const info = useHubInfo();
  return (
    <>
      <h1>Documentation</h1>
      <p className="lead">
        ai-agent-hub is a self-hosted server that gives coding tools and agents one place to get <b>reusable skills</b>, <b>deterministic dev tools</b> over{" "}
        <b>MCP</b>, and an <b>A2A agent</b> — with per-user API keys and admin-approved AI access.
      </p>
      <table className="table">
        <thead>
          <tr>
            <th>Endpoint</th>
            <th>URL</th>
            <th>Auth</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>MCP (Streamable HTTP)</td>
            <td><code>{info.endpoints.mcp}</code></td>
            <td>Bearer key with <code>tools:basic</code></td>
          </tr>
          <tr>
            <td>A2A (JSON-RPC, v1.0 + v0.3)</td>
            <td><code>{info.endpoints.a2a}</code></td>
            <td>Bearer key with <code>a2a:basic</code></td>
          </tr>
          <tr>
            <td>A2A agent card</td>
            <td><code>{info.endpoints.agentCard}</code></td>
            <td>Public</td>
          </tr>
          <tr>
            <td>REST API</td>
            <td><code>{info.publicUrl}/api</code></td>
            <td>Public catalog; key for content &amp; tools</td>
          </tr>
        </tbody>
      </table>
      <h2>Start here</h2>
      <ol className="steps">
        <li>
          <Link to="/signup">Create an account</Link> — you immediately get an API key for the free tier (skills, tools, A2A).
        </li>
        <li>
          <Link to="/docs/clients">Connect your coding tool</Link> — Claude Code, Gemini CLI, Codex, Copilot, Cursor, …
        </li>
        <li>
          Want the AI agent? <Link to="/docs/access">Request AI access</Link> from your dashboard, with your own model key or hub credits.
        </li>
        <li>
          Running your own hub? See the <Link to="/docs/quickstart">self-host quickstart</Link>.
        </li>
      </ol>
    </>
  );
}

export function Quickstart() {
  return (
    <>
      <h1>Self-host quickstart</h1>
      <p className="lead">The hub is one Node.js service (Express + SQLite) that also serves this website.</p>
      <h2>Option A — Docker</h2>
      <CodeBlock
        lang="bash"
        code={`git clone https://github.com/ArjunwadkarAjay/ai-agent-hub.git
cd ai-agent-hub
cp .env.example .env        # set HUB_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD, PUBLIC_URL
docker compose up -d --build`}
      />
      <h2>Option B — Node.js 22+</h2>
      <CodeBlock
        lang="bash"
        code={`npm install
npm run build
HUB_SECRET=$(openssl rand -base64 32) ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='change-me-please' npm start`}
      />
      <p>
        Open <code>http://localhost:8787</code>. Log in as the admin, then configure hub model keys under <b>Admin → Model providers</b> if you want to
        hand out AI credits.
      </p>
      <h2>Configuration</h2>
      <table className="table">
        <thead>
          <tr>
            <th>Variable</th>
            <th>Default</th>
            <th>Purpose</th>
          </tr>
        </thead>
        <tbody>
          {[
            ["PORT", "8787", "HTTP port"],
            ["PUBLIC_URL", "http://localhost:PORT", "External URL used in the agent card and setup snippets"],
            ["HUB_SECRET", "generated in data/", "Signs sessions and encrypts stored model keys. Set it in production and keep it stable"],
            ["ADMIN_EMAIL / ADMIN_PASSWORD", "—", "Seed an admin account on boot"],
            ["FIRST_USER_IS_ADMIN", "true", "If no admin exists, the first sign-up becomes admin"],
            ["DATA_DIR / DB_PATH", "./data, data/hub.db", "SQLite location"],
            ["SKILLS_DIR", "./skills", "Folder of SKILL.md skills"],
            ["RATE_LIMIT_PER_MINUTE", "120", "Per-key request budget for /mcp, /a2a, /api"],
            ["CORS_ORIGINS", "*", "Comma-separated origins allowed to use dashboard cookies cross-origin"],
            ["DEFAULT_MODEL_ANTHROPIC / _OPENAI / _GEMINI", "see .env.example", "Default model per provider"],
          ].map(([k, d, p]) => (
            <tr key={k}>
              <td><code>{k}</code></td>
              <td>{d}</td>
              <td>{p}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Callout kind="warn">Put the hub behind HTTPS (a reverse proxy such as Caddy or nginx) before handing out keys — API keys are bearer tokens.</Callout>
      <h2>Develop</h2>
      <CodeBlock lang="bash" code={`npm run dev        # backend on :8787 (tsx watch)\nnpm run dev:web    # website on :5173, proxied to the backend\nnpm test`} />
    </>
  );
}

export function AccessDocs() {
  return (
    <>
      <h1>Accounts, keys &amp; approval</h1>
      <p className="lead">Every request is made with a scoped API key. Free features work right after sign-up; AI features need an admin's approval.</p>
      <h2>Scopes</h2>
      <table className="table">
        <thead>
          <tr>
            <th>Scope</th>
            <th>Grants</th>
            <th>How to get it</th>
          </tr>
        </thead>
        <tbody>
          {(Object.keys(SCOPE_INFO) as Scope[]).map((s) => (
            <tr key={s}>
              <td><code>{s}</code></td>
              <td>{SCOPE_INFO[s].desc}</td>
              <td>{SCOPE_INFO[s].free ? <Badge tone="ok">automatic</Badge> : <Badge tone="warn">admin approval</Badge>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h2>Flow</h2>
      <ol className="steps">
        <li><b>Sign up.</b> Your account is active immediately with the free scopes and a <code>default</code> API key (shown once).</li>
        <li>
          <b>Create more keys</b> in the dashboard, each with its own subset of your scopes and an optional expiry — e.g. a read-only <code>skills:read</code> key
          for CI and a full key for your IDE. Revoke any key at any time.
        </li>
        <li>
          <b>Request AI access</b> (<code>ai:invoke</code>). Either:
          <ul>
            <li><b>Bring your own model key</b> (Anthropic, OpenAI or OpenAI-compatible, Gemini) — stored encrypted, used only for your requests, no credits used.</li>
            <li><b>Ask for hub AI credits</b> if you don't have a key — the admin decides how many; each AI request uses one credit from the hub's own provider key.</li>
          </ul>
        </li>
        <li><b>Admin reviews</b> pending requests in the Admin page and approves (optionally adjusting credits) or denies.</li>
        <li>
          After approval, <b>add <code>ai:invoke</code> to a key</b> (edit an existing key's scopes or create a new one). Keys never gain scopes automatically.
        </li>
      </ol>
      <Callout>
        Effective permissions of a key = <i>key scopes</i> ∩ <i>account scopes</i>. Suspending an account or removing a scope from it instantly affects all its keys.
      </Callout>
      <h2>Model key resolution</h2>
      <p>
        For an AI request the hub uses, in order: your own key for the requested provider (or any provider you configured) → the hub's key for that provider,
        consuming one credit → otherwise it returns <code>402</code> with instructions.
      </p>
    </>
  );
}

export function ClientsDocs() {
  const info = useHubInfo();
  const [key, setKey] = useState("");
  const k = key.trim() || KEY_PLACEHOLDER;
  return (
    <>
      <h1>Connect coding tools</h1>
      <p className="lead">
        Every tool talks to the same MCP endpoint: <code>{info.endpoints.mcp}</code> with an <code>Authorization: Bearer</code> header.
      </p>
      <label className="field inline">
        <span>Your API key (optional — fills the snippets locally, never sent anywhere)</span>
        <input type="password" placeholder={KEY_PLACEHOLDER} value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" />
      </label>
      <Tabs
        tabs={CLIENTS.map((c) => ({
          id: c.id,
          label: c.name,
          content: (
            <div>
              <p className="muted">{c.kind}</p>
              {c.steps.map((s, i) => (
                <div key={i} className="step">
                  <p>{s.text}</p>
                  {s.code && <CodeBlock code={fill(s.code, info.endpoints.mcp, k)} lang={s.lang} title={s.title} />}
                </div>
              ))}
              {c.skills && <Callout>{c.skills}</Callout>}
              {c.docs && (
                <p className="muted">
                  Reference: <a href={c.docs} target="_blank" rel="noreferrer">{c.docs}</a>
                </p>
              )}
            </div>
          ),
        }))}
      />
      <Callout kind="warn">
        Client config formats evolve quickly. If a snippet doesn't work, check the tool's own MCP documentation — the URL and header above are all any client needs.
      </Callout>
      <h2>Agents (A2A)</h2>
      <p>
        Autonomous agents and orchestrators that speak A2A discover the hub from its agent card at <code>{info.endpoints.agentCard}</code> and send messages to{" "}
        <code>{info.endpoints.a2a}</code> with the same bearer key. See <Link to="/docs/a2a">A2A endpoint</Link>.
      </p>
    </>
  );
}

export function SkillsDocs() {
  const { data, error } = useApi<{ skills: { name: string; description: string; tags: string[] }[] }>("/api/skills");
  return (
    <>
      <h1>Skills</h1>
      <p className="lead">
        Skills are folders with a <code>SKILL.md</code> (YAML frontmatter <code>name</code> + <code>description</code>, then markdown instructions) — the same
        format used by Claude Code and other agents. The hub serves them to every client.
      </p>
      <h2>Available skills</h2>
      {error && <Callout kind="warn">Could not load the catalog from the hub: {error}</Callout>}
      <div className="grid">
        {data?.skills.map((s) => (
          <div key={s.name} className="tile">
            <h4>{s.name}</h4>
            <p>{s.description}</p>
            <div>{s.tags.map((t) => <Badge key={t}>{t}</Badge>)}</div>
          </div>
        ))}
      </div>
      <h2>Ways to use a skill</h2>
      <table className="table">
        <tbody>
          <tr><td>MCP prompt</td><td>Pick it from your client's prompt / slash-command menu (e.g. <code>/mcp__ai-agent-hub__code-review</code> in Claude Code).</td></tr>
          <tr><td>MCP tool</td><td>The agent calls <code>list_skills</code> → <code>get_skill</code> and follows the instructions.</td></tr>
          <tr><td>MCP resource</td><td><code>skill://code-review</code></td></tr>
          <tr><td>A2A</td><td>Send <code>skills</code> or <code>skill code-review</code>; with AI access, <code>skill:code-review &lt;your diff&gt;</code>.</td></tr>
          <tr><td>REST</td><td><code>GET /api/skills/code-review</code></td></tr>
          <tr><td>As local files</td><td>Copy <code>skills/</code> into <code>.claude/skills/</code> (or your tool's skills folder).</td></tr>
        </tbody>
      </table>
      <h2>Add your own</h2>
      <CodeBlock
        title="skills/my-skill/SKILL.md"
        code={`---
name: my-skill
description: One sentence saying what it does and when to use it.
tags: [example]
---

# My skill

## Steps
1. ...`}
      />
      <p>Restart the hub (skills are loaded at startup). No code changes are needed.</p>
    </>
  );
}

export function McpDocs() {
  const info = useHubInfo();
  const { data } = useApi<{ tools: { name: string; description: string; scope: string }[] }>("/api/tools");
  return (
    <>
      <h1>MCP endpoint</h1>
      <p className="lead">
        <code>POST {info.endpoints.mcp}</code> — stateless Streamable HTTP transport. Each key only sees the tools its scopes allow.
      </p>
      <h2>Tools</h2>
      <table className="table">
        <thead>
          <tr><th>Tool</th><th>Description</th><th>Scope</th></tr>
        </thead>
        <tbody>
          {data?.tools.map((t) => (
            <tr key={t.name}>
              <td><code>{t.name}</code></td>
              <td>{t.description}</td>
              <td><Badge tone={t.scope === "ai:invoke" ? "warn" : "ok"}>{t.scope}</Badge></td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>Prompts: one per skill. Resources: <code>skill://{"{name}"}</code>.</p>
      <h2>Raw request</h2>
      <CodeBlock
        lang="bash"
        code={`curl -s ${info.endpoints.mcp} \\
  -H "Authorization: Bearer $HUB_API_KEY" \\
  -H "Content-Type: application/json" \\
  -H "Accept: application/json, text/event-stream" \\
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"semver_compare","arguments":{"a":"1.2.0","b":"1.10.0"}}}'`}
      />
      <h2>From code (TypeScript)</h2>
      <CodeBlock
        lang="ts"
        code={`import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const client = new Client({ name: "my-agent", version: "1.0.0" });
await client.connect(new StreamableHTTPClientTransport(new URL("${info.endpoints.mcp}"), {
  requestInit: { headers: { Authorization: \`Bearer \${process.env.HUB_API_KEY}\` } },
}));
console.log(await client.listTools());`}
      />
    </>
  );
}

export function A2ADocs() {
  const info = useHubInfo();
  return (
    <>
      <h1>A2A endpoint</h1>
      <p className="lead">
        The hub is an <a href="https://a2a-protocol.org" target="_blank" rel="noreferrer">Agent2Agent</a> agent. JSON-RPC at <code>{info.endpoints.a2a}</code>,
        protocol v1.0 with v0.3 compatibility. Discovery: <code>{info.endpoints.agentCard}</code>.
      </p>
      <h2>Commands</h2>
      <table className="table">
        <tbody>
          <tr><td><code>help</code></td><td>List commands</td><td><Badge tone="ok">free</Badge></td></tr>
          <tr><td><code>skills</code> · <code>skill &lt;name&gt;</code></td><td>List / fetch skills</td><td><Badge tone="ok">free</Badge></td></tr>
          <tr><td><code>tools</code> · <code>tool &lt;name&gt; {"{json}"}</code></td><td>Run deterministic tools; or send a data part <code>{'{"tool":"…","args":{…}}'}</code></td><td><Badge tone="ok">free</Badge></td></tr>
          <tr><td><code>skill:&lt;name&gt; &lt;text&gt;</code></td><td>Apply a skill with the AI agent</td><td><Badge tone="warn">ai:invoke</Badge></td></tr>
          <tr><td>anything else</td><td>Ask the AI coding assistant</td><td><Badge tone="warn">ai:invoke</Badge></td></tr>
        </tbody>
      </table>
      <h2>curl (A2A v1.0)</h2>
      <CodeBlock
        lang="bash"
        code={`curl -s ${info.endpoints.a2a} \\
  -H "Authorization: Bearer $HUB_API_KEY" \\
  -H "Content-Type: application/json" -H "A2A-Version: 1.0" \\
  -d '{"jsonrpc":"2.0","id":1,"method":"SendMessage",
       "params":{"message":{"messageId":"1","role":"ROLE_USER","parts":[{"text":"skill code-review"}]}}}'`}
      />
      <h2>Official JS SDK</h2>
      <CodeBlock
        lang="ts"
        code={`import { ClientFactory, JsonRpcTransportFactory } from "@a2a-js/sdk/client";

const fetchImpl: typeof fetch = (url, init) => {
  const headers = new Headers(init?.headers);
  headers.set("Authorization", \`Bearer \${process.env.HUB_API_KEY}\`);
  return fetch(url, { ...init, headers });
};
const factory = new ClientFactory({ transports: [new JsonRpcTransportFactory({ fetchImpl })] });
const client = await factory.createFromUrl("${info.publicUrl}");`}
      />
      <h2>Hub SDK (work in progress)</h2>
      <p>
        <code>packages/sdk</code> contains a thin <code>HubClient</code> (REST + A2A). It's the starting point for published TypeScript and Python SDKs that
        connect other agents outward to the hub.
      </p>
    </>
  );
}

export function ApiDocs() {
  const rows: [string, string, string][] = [
    ["GET", "/api/health", "Liveness"],
    ["GET", "/api/info", "Endpoints, scopes, providers"],
    ["GET", "/api/skills", "Skill catalog (public)"],
    ["GET", "/api/skills/:name", "Skill content — skills:read"],
    ["GET", "/api/tools", "Tool catalog with JSON Schemas (public)"],
    ["POST", "/api/tools/:name", "Run a tool, JSON body = args — tool's scope"],
    ["POST", "/api/ask", "{prompt, skill?, provider?, model?} — ai:invoke"],
    ["POST", "/api/auth/signup", "{email, password, name?, requestAi?, requestCredits?, reason?, providerKey?}"],
    ["POST", "/api/auth/login · /logout", "Session cookie for the dashboard"],
    ["GET", "/api/auth/me", "Current user + AI availability"],
    ["GET/POST", "/api/account/keys", "List / create scoped API keys (session)"],
    ["PATCH/DELETE", "/api/account/keys/:id", "Change scopes / revoke"],
    ["GET/PUT/DELETE", "/api/account/provider-keys/:provider", "Bring-your-own model keys"],
    ["GET/POST", "/api/account/access-requests", "Request ai:invoke or credits"],
    ["GET", "/api/account/usage", "Your usage"],
    ["*", "/api/admin/…", "users, keys, requests/:id/decision, providers, usage (admin)"],
  ];
  return (
    <>
      <h1>REST API</h1>
      <p className="lead">
        Machine endpoints take <code>Authorization: Bearer aah_…</code> (or <code>X-API-Key</code>). Account endpoints use the dashboard session cookie —
        API keys cannot manage keys or accounts.
      </p>
      <table className="table">
        <thead>
          <tr><th>Method</th><th>Path</th><th>Notes</th></tr>
        </thead>
        <tbody>
          {rows.map(([m, p, n]) => (
            <tr key={m + p}>
              <td><code>{m}</code></td>
              <td><code>{p}</code></td>
              <td>{n}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>Errors are <code>{'{"error":{"code","message"}}'}</code> with a matching HTTP status (401, 402 no credits / model key, 403 scope, 429 rate limit).</p>
    </>
  );
}
