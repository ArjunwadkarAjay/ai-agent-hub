import { useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router";
import { api, PROVIDERS, PROVIDER_LABEL, SCOPE_INFO, type AccessRequest, type ApiKey, type Provider, type ProviderKey, type Scope } from "../api";
import { useAuth } from "../auth";
import { useApi } from "../hooks";
import { Badge, Callout, Card, CodeBlock, ErrorText, fmtDate } from "../components/ui";

const ALL: Scope[] = ["skills:read", "tools:basic", "a2a:basic", "ai:invoke"];

export function Dashboard() {
  const { user, ai, loading, refresh } = useAuth();
  if (loading) return <div className="page"><p>Loading…</p></div>;
  if (!user) return <Navigate to="/login" replace />;
  return (
    <div className="page">
      <h1>Dashboard</h1>
      <div className="stats">
        <div className="stat"><span>Account</span><b>{user.email}</b><small>{user.role}</small></div>
        <div className="stat"><span>Scopes</span><b>{user.scopes.length} / {ALL.length}</b><small>{user.scopes.includes("ai:invoke") ? "AI enabled" : "free tier"}</small></div>
        <div className="stat"><span>Hub AI credits</span><b>{user.aiCredits}</b><small>1 credit = 1 AI request</small></div>
        <div className="stat"><span>Own model keys</span><b>{ai?.byok.length ?? 0}</b><small>{ai?.byok.join(", ") || "none"}</small></div>
      </div>
      <ApiKeys scopes={user.scopes} />
      <AccessRequests scopes={user.scopes} onChange={refresh} />
      <ProviderKeys onChange={refresh} />
      <Usage />
    </div>
  );
}

function ScopePicker({ held, value, onChange }: { held: Scope[]; value: Scope[]; onChange: (s: Scope[]) => void }) {
  return (
    <div className="scopes">
      {ALL.map((s) => (
        <label key={s} className={held.includes(s) ? "check" : "check disabled"} title={held.includes(s) ? SCOPE_INFO[s].desc : "Not granted to your account"}>
          <input type="checkbox" disabled={!held.includes(s)} checked={value.includes(s)} onChange={(e) => onChange(e.target.checked ? [...value, s] : value.filter((x) => x !== s))} />
          <code>{s}</code>
        </label>
      ))}
    </div>
  );
}

function ApiKeys({ scopes }: { scopes: Scope[] }) {
  const { data, reload } = useApi<{ keys: ApiKey[] }>("/api/account/keys");
  const [name, setName] = useState("");
  const [sel, setSel] = useState<Scope[]>(scopes.filter((s) => SCOPE_INFO[s].free));
  const [days, setDays] = useState("");
  const [secret, setSecret] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [editScopes, setEditScopes] = useState<Scope[]>([]);

  const create = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const r = await api<{ secret: string }>("/api/account/keys", { body: { name, scopes: sel, ...(days ? { expiresInDays: Number(days) } : {}) } });
      setSecret(r.secret);
      setName("");
      reload();
    } catch (err) {
      setError((err as Error).message);
    }
  };
  const revoke = async (id: string) => {
    if (!confirm("Revoke this key? Clients using it will stop working.")) return;
    await api(`/api/account/keys/${id}`, { method: "DELETE" });
    reload();
  };
  const saveScopes = async (id: string) => {
    try {
      await api(`/api/account/keys/${id}`, { method: "PATCH", body: { scopes: editScopes } });
      setEditing(null);
      reload();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <Card title="API keys">
      <p className="muted">Create separate keys for different tools or people, each limited to the scopes it needs. Effective access = key scopes ∩ your account scopes.</p>
      {secret && (
        <Callout kind="ok">
          New key created — copy it now, it won't be shown again.
          <CodeBlock code={secret} title="API key" />
          <Link to="/docs/clients">Set it up in your tools →</Link>
        </Callout>
      )}
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr><th>Name</th><th>Key</th><th>Scopes</th><th>Last used</th><th>Expires</th><th /></tr>
          </thead>
          <tbody>
            {data?.keys.map((k) => (
              <tr key={k.id} className={k.revokedAt ? "revoked" : ""}>
                <td>{k.name}</td>
                <td><code>{k.prefix}…</code></td>
                <td>
                  {editing === k.id ? (
                    <ScopePicker held={scopes} value={editScopes} onChange={setEditScopes} />
                  ) : (
                    k.scopes.map((s) => <Badge key={s} tone={scopes.includes(s) ? (s === "ai:invoke" ? "accent" : "neutral") : "bad"}>{s}</Badge>)
                  )}
                </td>
                <td>{fmtDate(k.lastUsedAt)}</td>
                <td>{k.revokedAt ? <Badge tone="bad">revoked</Badge> : fmtDate(k.expiresAt)}</td>
                <td className="actions">
                  {!k.revokedAt &&
                    (editing === k.id ? (
                      <>
                        <button className="btn sm" onClick={() => void saveScopes(k.id)}>Save</button>
                        <button className="btn-ghost sm" onClick={() => setEditing(null)}>Cancel</button>
                      </>
                    ) : (
                      <>
                        <button className="btn-ghost sm" onClick={() => (setEditing(k.id), setEditScopes(k.scopes))}>Scopes</button>
                        <button className="btn-ghost sm danger" onClick={() => void revoke(k.id)}>Revoke</button>
                      </>
                    ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <form className="inline-form" onSubmit={create}>
        <label className="field">
          <span>New key name</span>
          <input required maxLength={60} placeholder="e.g. laptop-claude-code" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="field narrow">
          <span>Expires in (days)</span>
          <input type="number" min={1} placeholder="never" value={days} onChange={(e) => setDays(e.target.value)} />
        </label>
        <div className="field">
          <span>Scopes</span>
          <ScopePicker held={scopes} value={sel} onChange={setSel} />
        </div>
        <button className="btn">Create key</button>
      </form>
      <ErrorText error={error} />
    </Card>
  );
}

function AccessRequests({ scopes, onChange }: { scopes: Scope[]; onChange: () => void }) {
  const { data, reload } = useApi<{ requests: AccessRequest[] }>("/api/account/access-requests");
  const [kind, setKind] = useState<"scope" | "credits">("scope");
  const [credits, setCredits] = useState(100);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api("/api/account/access-requests", { body: kind === "scope" ? { kind, scope: "ai:invoke", reason } : { kind, credits, reason } });
      setReason("");
      reload();
      onChange();
    } catch (err) {
      setError((err as Error).message);
    }
  };
  const hasAi = scopes.includes("ai:invoke");
  return (
    <Card title="AI access">
      {hasAi ? (
        <Callout kind="ok">AI access is approved for your account. Add <code>ai:invoke</code> to a key (Scopes button above) to use it from your tools.</Callout>
      ) : (
        <p className="muted">Request <code>ai:invoke</code> to use the hub's AI agent. If you have your own model key, add it below; otherwise request hub credits.</p>
      )}
      <form className="inline-form" onSubmit={submit}>
        <label className="field narrow">
          <span>Request</span>
          <select value={kind} onChange={(e) => setKind(e.target.value as "scope" | "credits")}>
            {!hasAi && <option value="scope">AI access (ai:invoke)</option>}
            <option value="credits">Hub AI credits</option>
          </select>
        </label>
        {kind === "credits" && (
          <label className="field narrow">
            <span>Credits</span>
            <input type="number" min={1} value={credits} onChange={(e) => setCredits(Number(e.target.value))} />
          </label>
        )}
        <label className="field">
          <span>Reason</span>
          <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="What will you use it for?" />
        </label>
        <button className="btn">Send request</button>
      </form>
      <ErrorText error={error} />
      {data && data.requests.length > 0 && (
        <table className="table">
          <thead><tr><th>Requested</th><th>What</th><th>Status</th><th>Note</th></tr></thead>
          <tbody>
            {data.requests.map((r) => (
              <tr key={r.id}>
                <td>{fmtDate(r.createdAt)}</td>
                <td>{r.kind === "scope" ? <code>{r.scope}</code> : `${r.creditsRequested} credits`}</td>
                <td><Badge tone={r.status === "approved" ? "ok" : r.status === "denied" ? "bad" : "warn"}>{r.status}</Badge></td>
                <td>{r.note ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  );
}

function ProviderKeys({ onChange }: { onChange: () => void }) {
  const { data, reload } = useApi<{ providerKeys: ProviderKey[] }>("/api/account/provider-keys");
  return (
    <Card title="Your model keys (bring your own)">
      <p className="muted">Stored encrypted on the hub and used only for your AI requests — these never consume hub credits. Keys are write-only: only the last 4 characters are shown.</p>
      <ProviderKeyEditor base="/api/account/provider-keys" keys={data?.providerKeys ?? []} onSaved={() => (reload(), onChange())} />
    </Card>
  );
}

export function ProviderKeyEditor({ base, keys, onSaved }: { base: string; keys: ProviderKey[]; onSaved: () => void }) {
  const [provider, setProvider] = useState<Provider>("anthropic");
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [model, setModel] = useState("");
  const [error, setError] = useState<string | null>(null);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api(`${base}/${provider}`, { method: "PUT", body: { apiKey, ...(baseUrl ? { baseUrl } : {}), ...(model ? { model } : {}) } });
      setApiKey("");
      onSaved();
    } catch (err) {
      setError((err as Error).message);
    }
  };
  const remove = async (p: Provider) => {
    await api(`${base}/${p}`, { method: "DELETE" });
    onSaved();
  };
  return (
    <>
      {keys.length > 0 && (
        <table className="table">
          <thead><tr><th>Provider</th><th>Key</th><th>Model</th><th>Base URL</th><th /></tr></thead>
          <tbody>
            {keys.map((k) => (
              <tr key={k.provider}>
                <td>{PROVIDER_LABEL[k.provider]}</td>
                <td><code>…{k.last4}</code></td>
                <td>{k.model ?? "default"}</td>
                <td>{k.baseUrl ?? "—"}</td>
                <td className="actions"><button className="btn-ghost sm danger" onClick={() => void remove(k.provider)}>Remove</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <form className="inline-form" onSubmit={save}>
        <label className="field narrow">
          <span>Provider</span>
          <select value={provider} onChange={(e) => setProvider(e.target.value as Provider)}>
            {PROVIDERS.map((p) => <option key={p} value={p}>{PROVIDER_LABEL[p]}</option>)}
          </select>
        </label>
        <label className="field">
          <span>API key</span>
          <input type="password" required minLength={8} value={apiKey} onChange={(e) => setApiKey(e.target.value)} autoComplete="off" />
        </label>
        <label className="field narrow">
          <span>Model (optional)</span>
          <input value={model} onChange={(e) => setModel(e.target.value)} placeholder="default" />
        </label>
        {provider === "openai" && (
          <label className="field">
            <span>Base URL (optional)</span>
            <input type="url" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="https://api.openai.com/v1" />
          </label>
        )}
        <button className="btn">Save key</button>
      </form>
      <ErrorText error={error} />
    </>
  );
}

function Usage() {
  const { data } = useApi<{ totals: { calls: number; inputTokens: number; outputTokens: number; credits: number }; byAction: { channel: string; action: string; calls: number }[] }>(
    "/api/account/usage",
  );
  if (!data) return null;
  return (
    <Card title="Usage">
      <p className="muted">
        {data.totals.calls} calls · {data.totals.inputTokens + data.totals.outputTokens} model tokens · {data.totals.credits} credits used
      </p>
      {data.byAction.length > 0 && (
        <table className="table">
          <thead><tr><th>Channel</th><th>Action</th><th>Calls</th></tr></thead>
          <tbody>
            {data.byAction.map((r) => (
              <tr key={r.channel + r.action}><td>{r.channel}</td><td><code>{r.action}</code></td><td>{r.calls}</td></tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  );
}
