import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { KeyRound } from "lucide-react";
import { Badge, Callout, CodeBlock, EmptyState, Rich, SkeletonRows } from "../components/ui";
import { CLIENTS, fill, KEY_PLACEHOLDER } from "../data/clients";
import { useApi, useHubInfo } from "../hooks";
import { SCOPE_INFO, type Scope } from "../api";
import { useAuth } from "../auth";
import { useT } from "../i18n";

// One-click deploy: prompts for HUB_SECRET/ADMIN_EMAIL/ADMIN_PASSWORD and provisions Neon.
const DEPLOY_URL =
  "https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FArjunwadkarAjay%2Fai-agent-hub&project-name=ai-agent-hub&repository-name=ai-agent-hub&env=HUB_SECRET%2CADMIN_EMAIL%2CADMIN_PASSWORD&stores=%5B%7B%22type%22%3A%22integration%22%2C%22integrationSlug%22%3A%22neon%22%2C%22productSlug%22%3A%22neon%22%2C%22protocol%22%3A%22storage%22%7D%5D";

function Head({ k }: { k: string }) {
  const t = useT();
  return (
    <>
      <h1>{t(`docs.nav.${k}`)}</h1>
      <p className="lead"><Rich text={t(`docs.${k}.lead`)} /></p>
    </>
  );
}

function Toc({ items }: { items: [string, string][] }) {
  const t = useT();
  return (
    <nav className="toc" aria-label={t("docs.onThisPage")}>
      <span>{t("docs.onThisPage")}:</span>
      {items.map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}
    </nav>
  );
}

export function DocsOverview() {
  const info = useHubInfo();
  const t = useT();
  const rows: [string, string, string][] = [
    [t("docs.overview.mcp"), info.endpoints.mcp, t("docs.overview.authKey", { scope: "tools:basic" })],
    [t("docs.overview.a2a"), info.endpoints.a2a, t("docs.overview.authKey", { scope: "a2a:basic" })],
    [t("docs.overview.card"), info.endpoints.agentCard, t("docs.overview.public")],
    [t("docs.overview.rest"), `${info.publicUrl}/api`, t("docs.overview.restAuth")],
  ];
  return (
    <>
      <Head k="overview" />
      <div className="card flush table-wrap">
        <table className="table">
          <thead><tr><th>{t("docs.overview.endpoint")}</th><th>URL</th><th>{t("docs.overview.auth")}</th></tr></thead>
          <tbody>
            {rows.map(([a, b, c]) => <tr key={a}><td>{a}</td><td><code>{b}</code></td><td>{c}</td></tr>)}
          </tbody>
        </table>
      </div>
      <h2>{t("docs.overview.startHere")}</h2>
      <ol className="numbered">
        <li><Link to="/signup">{t("docs.overview.s1link")}</Link> — {t("docs.overview.s1")}</li>
        <li><Link to="/docs/clients">{t("docs.overview.s2link")}</Link> — {t("docs.overview.s2")}</li>
        <li><Link to="/docs/access">{t("docs.overview.s3link")}</Link> — {t("docs.overview.s3")}</li>
        <li><Link to="/docs/quickstart">{t("docs.overview.s4link")}</Link> — {t("docs.overview.s4")}</li>
      </ol>
    </>
  );
}

export function Quickstart() {
  const t = useT();
  const vars: [string, string, string][] = [
    ["PORT", "8787", "port"],
    ["PUBLIC_URL", "http://localhost:PORT", "publicUrl"],
    ["HUB_SECRET", "data/.hub-secret", "secret"],
    ["ADMIN_EMAIL / ADMIN_PASSWORD", "—", "admin"],
    ["FIRST_USER_IS_ADMIN", "true", "firstAdmin"],
    ["DATA_DIR / DB_PATH", "./data", "db"],
    ["SKILLS_DIR", "./skills", "skills"],
    ["RATE_LIMIT_PER_MINUTE", "120", "rate"],
    ["CORS_ORIGINS", "*", "cors"],
    ["DEFAULT_MODEL_*", "apps/server/.env.example", "models"],
  ];
  return (
    <>
      <Head k="quickstart" />
      <Toc items={[["vercel", t("docs.quickstart.vercel")], ["node", t("docs.quickstart.node")], ["config", t("docs.quickstart.config")], ["dev", t("docs.quickstart.dev")]]} />
      <h2 id="vercel">{t("docs.quickstart.vercel")}</h2>
      <p>{t("docs.quickstart.vercelLead")}</p>
      <p>
        <a href={DEPLOY_URL} target="_blank" rel="noreferrer">
          <img src="https://vercel.com/button" alt="Deploy with Vercel" width={135} height={40} />
        </a>
      </p>
      <p><Rich text={t("docs.quickstart.vercelFork")} /></p>
      <h2 id="node">{t("docs.quickstart.node")}</h2>
      <CodeBlock lang="bash" code={`git clone https://github.com/ArjunwadkarAjay/ai-agent-hub.git
cd ai-agent-hub
cp apps/server/.env.example .env   # HUB_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD, PUBLIC_URL
npm install
npm run build
HUB_SECRET=$(openssl rand -base64 32) ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='change-me-please' npm start`} />
      <p><Rich text={t("docs.quickstart.after")} /></p>
      <h2 id="config">{t("docs.quickstart.config")}</h2>
      <div className="card flush table-wrap">
        <table className="table">
          <thead><tr><th>{t("docs.quickstart.variable")}</th><th>{t("docs.quickstart.default")}</th><th>{t("docs.quickstart.purpose")}</th></tr></thead>
          <tbody>
            {vars.map(([k, d, p]) => <tr key={k}><td><code>{k}</code></td><td>{d}</td><td>{t(`docs.quickstart.vars.${p}`)}</td></tr>)}
          </tbody>
        </table>
      </div>
      <Callout kind="warn">{t("docs.quickstart.https")}</Callout>
      <h2 id="dev">{t("docs.quickstart.dev")}</h2>
      <CodeBlock lang="bash" code={`npm run dev        # backend :8787\nnpm run dev:web    # website :5173\nnpm test`} />
    </>
  );
}

export function AccessDocs() {
  const t = useT();
  return (
    <>
      <Head k="access" />
      <h2>{t("docs.access.scopes")}</h2>
      <div className="card flush table-wrap">
        <table className="table">
          <thead><tr><th>{t("docs.access.scope")}</th><th>{t("docs.access.grants")}</th><th>{t("docs.access.how")}</th></tr></thead>
          <tbody>
            {(Object.keys(SCOPE_INFO) as Scope[]).map((s) => (
              <tr key={s}>
                <td><code>{s}</code></td>
                <td>{t(`scopes.${s}.desc`)}</td>
                <td>{SCOPE_INFO[s].free ? <Badge tone="ok">{t("scopes.automatic")}</Badge> : <Badge tone="warn">{t("scopes.approval")}</Badge>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2>{t("docs.access.flow")}</h2>
      <ol className="numbered">
        {["f1", "f2", "f3", "f4", "f5"].map((k) => <li key={k}><Rich text={t(`docs.access.${k}`)} /></li>)}
      </ol>
      <Callout><Rich text={t("docs.access.effective")} /></Callout>
      <h2>{t("docs.access.resolution")}</h2>
      <p><Rich text={t("docs.access.resolutionBody")} /></p>
    </>
  );
}

export function ClientsDocs() {
  const info = useHubInfo();
  const t = useT();
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const [key, setKey] = useState("");
  const selected = CLIENTS.find((c) => c.id === params.get("client")) ?? CLIENTS[0];
  const k = key.trim() || KEY_PLACEHOLDER;
  const nameOf = (c: (typeof CLIENTS)[number]) => c.name || t(`clients.${c.id}.name`);
  return (
    <>
      <Head k="clients" />
      <div className="client-grid" role="tablist" aria-label={t("docs.clients.pick")}>
        {CLIENTS.map((c) => (
          <button
            key={c.id}
            type="button"
            role="tab"
            className="client-card"
            aria-selected={c.id === selected.id}
            onClick={() => setParams({ client: c.id }, { replace: true, preventScrollReset: true })}
          >
            <b>{nameOf(c)}</b>
            <small>{t(`clients.kinds.${c.kind}`)}</small>
          </button>
        ))}
      </div>

      <div className="key-bar">
        <div className="input-wrap" style={{ maxWidth: 460 }}>
          <KeyRound size={15} />
          <input className="input" type="password" placeholder={t("docs.clients.keyPlaceholder")} value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" aria-label={t("docs.clients.keyLabel")} />
        </div>
        <p className="field-hint" style={{ margin: "0.35rem 0 0" }}>
          {t("docs.clients.keyHint")} {user ? <Link to="/dashboard/keys">{t("docs.clients.myKeys")}</Link> : <Link to="/signup">{t("docs.clients.getKey")}</Link>}
        </p>
      </div>

      <h2>{nameOf(selected)}</h2>
      <ol className="numbered">
        {selected.steps.map((s, i) => (
          <li key={i}>
            <p><Rich text={t(`clients.${selected.id}.s${i}`)} /></p>
            {s.code && <CodeBlock code={fill(s.code, info.endpoints.mcp, k)} lang={s.lang} title={s.title} />}
          </li>
        ))}
      </ol>
      {selected.note && <Callout><Rich text={t(`clients.${selected.id}.note`)} /></Callout>}
      {selected.docs && <p className="muted small">{t("docs.clients.reference")}: <a href={selected.docs} target="_blank" rel="noreferrer">{selected.docs}</a></p>}
      <Callout kind="warn">{t("docs.clients.formatsChange")}</Callout>
      <h2>{t("docs.clients.agentsTitle")}</h2>
      <p><Rich text={t("docs.clients.agentsBody", { card: info.endpoints.agentCard, a2a: info.endpoints.a2a })} /></p>
    </>
  );
}

export function SkillsDocs() {
  const t = useT();
  const { data, error } = useApi<{ skills: { name: string; description: string; tags: string[] }[] }>("/api/skills");
  const ways: [string, string][] = [
    ["prompt", "/mcp__ai-agent-hub__code-review"],
    ["tool", "list_skills → get_skill"],
    ["resource", "skill://code-review"],
    ["a2a", "skill code-review"],
    ["rest", "GET /api/skills/code-review"],
    ["files", ".claude/skills/"],
  ];
  return (
    <>
      <Head k="skills" />
      <h2>{t("docs.skills.available")}</h2>
      {error && <Callout kind="warn">{t("common.loadFailed")}: {error}</Callout>}
      {!data && !error && <SkeletonRows rows={3} />}
      {data && data.skills.length === 0 && <EmptyState title={t("docs.skills.none")} />}
      <div className="grid-tiles">
        {data?.skills.map((s) => (
          <div key={s.name} className="tile">
            <h4>{s.name}</h4>
            <p lang="en">{s.description}</p>
            <div className="chips">{s.tags.map((tag) => <Badge key={tag} plain>{tag}</Badge>)}</div>
          </div>
        ))}
      </div>
      <h2>{t("docs.skills.ways")}</h2>
      <div className="card flush table-wrap">
        <table className="table">
          <tbody>
            {ways.map(([k, ex]) => <tr key={k}><td><b>{t(`docs.skills.way.${k}`)}</b></td><td><code>{ex}</code></td></tr>)}
          </tbody>
        </table>
      </div>
      <h2>{t("docs.skills.addOwn")}</h2>
      <CodeBlock title="skills/my-skill/SKILL.md" code={`---
name: my-skill
description: One sentence saying what it does and when to use it.
tags: [example]
---

# My skill

## Steps
1. ...`} />
      <p>{t("docs.skills.restart")}</p>
    </>
  );
}

export function McpDocs() {
  const info = useHubInfo();
  const t = useT();
  const { data } = useApi<{ tools: { name: string; description: string; scope: string }[] }>("/api/tools");
  return (
    <>
      <Head k="mcp" />
      <Toc items={[["tools", t("docs.mcp.tools")], ["raw", t("docs.mcp.raw")], ["code", t("docs.mcp.code")]]} />
      <h2 id="tools">{t("docs.mcp.tools")}</h2>
      <div className="card flush table-wrap">
        {!data ? <div style={{ padding: "1rem" }}><SkeletonRows /></div> : (
          <table className="table">
            <thead><tr><th>{t("docs.mcp.tool")}</th><th>{t("docs.mcp.description")}</th><th>{t("docs.access.scope")}</th></tr></thead>
            <tbody>
              {data.tools.map((tool) => (
                <tr key={tool.name}>
                  <td><code>{tool.name}</code></td>
                  <td lang="en">{tool.description}</td>
                  <td><Badge tone={tool.scope === "ai:invoke" ? "warn" : "ok"} mono>{tool.scope}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <p><Rich text={t("docs.mcp.promptsNote")} /></p>
      <h2 id="raw">{t("docs.mcp.raw")}</h2>
      <CodeBlock lang="bash" code={`curl -s ${info.endpoints.mcp} \\
  -H "Authorization: Bearer $HUB_API_KEY" \\
  -H "Content-Type: application/json" \\
  -H "Accept: application/json, text/event-stream" \\
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"semver_compare","arguments":{"a":"1.2.0","b":"1.10.0"}}}'`} />
      <h2 id="code">{t("docs.mcp.code")}</h2>
      <CodeBlock lang="ts" code={`import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const client = new Client({ name: "my-agent", version: "1.0.0" });
await client.connect(new StreamableHTTPClientTransport(new URL("${info.endpoints.mcp}"), {
  requestInit: { headers: { Authorization: \`Bearer \${process.env.HUB_API_KEY}\` } },
}));
console.log(await client.listTools());`} />
    </>
  );
}

export function A2ADocs() {
  const info = useHubInfo();
  const t = useT();
  const cmds: [string, string, boolean][] = [
    ["help", "help", true],
    ["skills · skill <name>", "skills", true],
    ['tools · tool <name> {json}', "tools", true],
    ["skill:<name> <text>", "applySkill", false],
    ["…", "ask", false],
  ];
  return (
    <>
      <Head k="a2a" />
      <p><Rich text={t("docs.a2a.endpoints", { a2a: info.endpoints.a2a, card: info.endpoints.agentCard })} /></p>
      <h2>{t("docs.a2a.commands")}</h2>
      <div className="card flush table-wrap">
        <table className="table">
          <tbody>
            {cmds.map(([c, k, free]) => (
              <tr key={k}>
                <td><code>{c}</code></td>
                <td>{t(`docs.a2a.cmd.${k}`)}</td>
                <td className="end">{free ? <Badge tone="ok">{t("scopes.free")}</Badge> : <Badge tone="warn" mono>ai:invoke</Badge>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2>curl (A2A v1.0)</h2>
      <CodeBlock lang="bash" code={`curl -s ${info.endpoints.a2a} \\
  -H "Authorization: Bearer $HUB_API_KEY" \\
  -H "Content-Type: application/json" -H "A2A-Version: 1.0" \\
  -d '{"jsonrpc":"2.0","id":1,"method":"SendMessage",
       "params":{"message":{"messageId":"1","role":"ROLE_USER","parts":[{"text":"skill code-review"}]}}}'`} />
      <h2>{t("docs.a2a.sdk")}</h2>
      <CodeBlock lang="ts" code={`import { ClientFactory, JsonRpcTransportFactory } from "@a2a-js/sdk/client";

const fetchImpl: typeof fetch = (url, init) => {
  const headers = new Headers(init?.headers);
  headers.set("Authorization", \`Bearer \${process.env.HUB_API_KEY}\`);
  return fetch(url, { ...init, headers });
};
const factory = new ClientFactory({ transports: [new JsonRpcTransportFactory({ fetchImpl })] });
const client = await factory.createFromUrl("${info.publicUrl}");`} />
      <h2>{t("docs.a2a.hubSdk")}</h2>
      <p><Rich text={t("docs.a2a.hubSdkBody")} /></p>
    </>
  );
}

export function ApiDocs() {
  const t = useT();
  const rows: [string, string, string][] = [
    ["GET", "/api/health", "health"],
    ["GET", "/api/info", "info"],
    ["GET", "/api/skills", "skills"],
    ["GET", "/api/skills/:name", "skill"],
    ["GET", "/api/tools", "tools"],
    ["POST", "/api/tools/:name", "runTool"],
    ["POST", "/api/ask", "ask"],
    ["POST", "/api/auth/signup", "signup"],
    ["POST", "/api/auth/login · /logout", "login"],
    ["GET", "/api/auth/me", "me"],
    ["GET/POST", "/api/account/keys", "keys"],
    ["PATCH/DELETE", "/api/account/keys/:id", "key"],
    ["GET/PUT/DELETE", "/api/account/provider-keys/:provider", "providerKeys"],
    ["GET/POST", "/api/account/access-requests", "requests"],
    ["GET", "/api/account/usage", "usage"],
    ["*", "/api/admin/…", "admin"],
  ];
  return (
    <>
      <Head k="api" />
      <div className="card flush table-wrap">
        <table className="table">
          <thead><tr><th>{t("docs.api.method")}</th><th>{t("docs.api.path")}</th><th>{t("docs.api.notes")}</th></tr></thead>
          <tbody>
            {rows.map(([m, p, n]) => <tr key={m + p}><td><Badge plain mono>{m}</Badge></td><td><code>{p}</code></td><td><Rich text={t(`docs.api.rows.${n}`)} /></td></tr>)}
          </tbody>
        </table>
      </div>
      <p><Rich text={t("docs.api.errors")} /></p>
    </>
  );
}
