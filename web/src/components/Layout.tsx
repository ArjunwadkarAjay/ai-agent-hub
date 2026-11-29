import { Link, NavLink, Outlet } from "react-router";
import { useAuth } from "../auth";

export function Layout() {
  const { user, logout } = useAuth();
  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-inner">
          <Link to="/" className="brand">
            <img src="/favicon.svg" alt="" width={24} height={24} />
            <span>ai-agent-hub</span>
          </Link>
          <nav className="topnav">
            <NavLink to="/docs">Docs</NavLink>
            <NavLink to="/docs/clients">Connect</NavLink>
            <NavLink to="/docs/skills">Skills</NavLink>
            {user ? (
              <>
                <NavLink to="/dashboard">Dashboard</NavLink>
                {user.role === "admin" && <NavLink to="/admin">Admin</NavLink>}
                <button className="btn-ghost sm" onClick={() => void logout()}>
                  Log out
                </button>
              </>
            ) : (
              <>
                <NavLink to="/login">Log in</NavLink>
                <Link to="/signup" className="btn sm">
                  Get an API key
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>
      <main>
        <Outlet />
      </main>
      <footer className="footer">
        <span>ai-agent-hub · self-hosted MCP + A2A + Skills</span>
        <span>
          <a href="/api/info">API info</a> · <a href="/.well-known/agent-card.json">Agent card</a>
        </span>
      </footer>
    </div>
  );
}

const DOCS = [
  ["", "Overview"],
  ["quickstart", "Self-host quickstart"],
  ["access", "Accounts, keys & approval"],
  ["clients", "Connect coding tools"],
  ["skills", "Skills"],
  ["mcp", "MCP endpoint"],
  ["a2a", "A2A endpoint"],
  ["api", "REST API"],
] as const;

export function DocsLayout() {
  return (
    <div className="docs">
      <aside className="docs-nav">
        {DOCS.map(([slug, label]) => (
          <NavLink key={slug} to={`/docs${slug ? "/" + slug : ""}`} end>
            {label}
          </NavLink>
        ))}
      </aside>
      <article className="docs-body">
        <Outlet />
      </article>
    </div>
  );
}
