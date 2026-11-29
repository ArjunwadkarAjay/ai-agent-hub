import { Link } from "react-router";
import { CodeBlock } from "../components/ui";
import { useHubInfo } from "../hooks";

export function Home() {
  const info = useHubInfo();
  return (
    <div className="home">
      <section className="hero">
        <p className="eyebrow">Self-hosted · MCP · A2A · Skills</p>
        <h1>One hub for every coding agent you use.</h1>
        <p className="lead">
          Give Claude Code, Gemini CLI, Codex, Copilot, Cursor and your own autonomous agents the same reusable skills and dev tools — over standard MCP and
          A2A endpoints, with per-user keys you control.
        </p>
        <div className="hero-actions">
          <Link to="/signup" className="btn">Get a free API key</Link>
          <Link to="/docs/clients" className="btn-ghost">Connect a tool →</Link>
        </div>
        <CodeBlock lang="bash" title="Claude Code, in one line" code={`claude mcp add --transport http ai-agent-hub ${info.endpoints.mcp} \\\n  --header "Authorization: Bearer $HUB_API_KEY"`} />
      </section>

      <section className="features">
        <div className="feature">
          <h3>Skills</h3>
          <p>Code review, commit messages, tests, debugging, refactoring, docs and security review — as SKILL.md files every client can load.</p>
          <Link to="/docs/skills">Browse skills →</Link>
        </div>
        <div className="feature">
          <h3>MCP at <code>/mcp</code></h3>
          <p>Deterministic tools agents reach for constantly: regex, JSON, hashing, JWT, semver, conventional-commit lint, diffs. No model needed.</p>
          <Link to="/docs/mcp">See tools →</Link>
        </div>
        <div className="feature">
          <h3>A2A at <code>/a2a</code></h3>
          <p>An Agent2Agent endpoint with a public agent card, so other agents can discover the hub and call it — the base for upcoming SDKs.</p>
          <Link to="/docs/a2a">A2A guide →</Link>
        </div>
      </section>

      <section className="flow">
        <h2>How access works</h2>
        <ol className="flow-steps">
          <li><b>Sign up</b><span>Free scopes and a key, instantly.</span></li>
          <li><b>Scope your keys</b><span>Different keys, different permissions.</span></li>
          <li><b>Request AI</b><span>Bring a model key or ask for credits.</span></li>
          <li><b>Admin approves</b><span>You decide who gets AI preview access.</span></li>
        </ol>
        <Link to="/docs/access">Read the access model →</Link>
      </section>
    </div>
  );
}
