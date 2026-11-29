import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router";
import { api, PROVIDERS, PROVIDER_LABEL, type Provider } from "../api";
import { useAuth } from "../auth";
import { Callout, CodeBlock, ErrorText } from "../components/ui";

export function Login() {
  const { user, refresh } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to="/dashboard" replace />;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/api/auth/login", { body: { email, password } });
      await refresh();
      nav("/dashboard");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="auth">
      <form className="card form" onSubmit={submit}>
        <h1>Log in</h1>
        <label className="field">
          <span>Email</span>
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
        </label>
        <label className="field">
          <span>Password</span>
          <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
        </label>
        <ErrorText error={error} />
        <button className="btn" disabled={busy}>{busy ? "Logging in…" : "Log in"}</button>
        <p className="muted">No account? <Link to="/signup">Sign up</Link></p>
      </form>
    </div>
  );
}

export function Signup() {
  const { refresh } = useAuth();
  const nav = useNavigate();
  const [form, setForm] = useState({ email: "", password: "", name: "" });
  const [ai, setAi] = useState<"none" | "byok" | "credits">("none");
  const [provider, setProvider] = useState<Provider>("anthropic");
  const [providerKey, setProviderKey] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [credits, setCredits] = useState(100);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<{ secret: string; admin: boolean } | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const body: Record<string, unknown> = { ...form };
      if (ai === "byok") {
        body.requestAi = true;
        body.reason = reason;
        body.providerKey = { provider, apiKey: providerKey, ...(baseUrl ? { baseUrl } : {}) };
      } else if (ai === "credits") {
        body.requestCredits = credits;
        body.reason = reason;
      }
      const res = await api<{ apiKey: { secret: string }; user: { role: string } }>("/api/auth/signup", { body });
      setCreated({ secret: res.apiKey.secret, admin: res.user.role === "admin" });
      await refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (created) {
    return (
      <div className="auth">
        <div className="card form">
          <h1>You're in</h1>
          {created.admin && <Callout kind="ok">You are the first user, so this account is the hub admin.</Callout>}
          <p>Your free-tier API key — copy it now, it won't be shown again:</p>
          <CodeBlock code={created.secret} title="API key" />
          {ai !== "none" && !created.admin && <Callout>Your AI access request is waiting for an admin. You'll see its status on your dashboard.</Callout>}
          <div className="row">
            <button className="btn" onClick={() => nav("/docs/clients")}>Connect a tool</button>
            <button className="btn-ghost" onClick={() => nav("/dashboard")}>Go to dashboard</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="auth">
      <form className="card form" onSubmit={submit}>
        <h1>Create your account</h1>
        <p className="muted">Skills, MCP tools and A2A commands are free. AI features need admin approval.</p>
        <label className="field">
          <span>Name</span>
          <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoComplete="name" />
        </label>
        <label className="field">
          <span>Email</span>
          <input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} autoComplete="email" />
        </label>
        <label className="field">
          <span>Password (min 8 characters)</span>
          <input type="password" required minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="new-password" />
        </label>

        <fieldset className="field">
          <legend>AI agent access (optional)</legend>
          <label className="radio"><input type="radio" checked={ai === "none"} onChange={() => setAi("none")} /> Not now — free features only</label>
          <label className="radio"><input type="radio" checked={ai === "byok"} onChange={() => setAi("byok")} /> I have my own model API key</label>
          <label className="radio"><input type="radio" checked={ai === "credits"} onChange={() => setAi("credits")} /> I don't have a key — request hub AI credits</label>
        </fieldset>

        {ai === "byok" && (
          <>
            <label className="field">
              <span>Provider</span>
              <select value={provider} onChange={(e) => setProvider(e.target.value as Provider)}>
                {PROVIDERS.map((p) => <option key={p} value={p}>{PROVIDER_LABEL[p]}</option>)}
              </select>
            </label>
            <label className="field">
              <span>API key (stored encrypted; only used for your requests)</span>
              <input type="password" required value={providerKey} onChange={(e) => setProviderKey(e.target.value)} autoComplete="off" />
            </label>
            {provider === "openai" && (
              <label className="field">
                <span>Base URL (optional, for OpenAI-compatible APIs)</span>
                <input type="url" placeholder="https://openrouter.ai/api/v1" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} />
              </label>
            )}
          </>
        )}
        {ai === "credits" && (
          <label className="field">
            <span>Credits requested (1 credit = 1 AI request)</span>
            <input type="number" min={1} max={100000} value={credits} onChange={(e) => setCredits(Number(e.target.value))} />
          </label>
        )}
        {ai !== "none" && (
          <label className="field">
            <span>What will you use it for? (helps the admin decide)</span>
            <textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
          </label>
        )}
        <ErrorText error={error} />
        <button className="btn" disabled={busy}>{busy ? "Creating…" : "Create account"}</button>
        <p className="muted">Already have an account? <Link to="/login">Log in</Link></p>
      </form>
    </div>
  );
}
