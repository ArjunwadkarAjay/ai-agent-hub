import { useState } from "react";
import { Navigate } from "react-router";
import { api, type AccessRequest, type ApiKey, type ProviderKey, type Scope, type User } from "../api";
import { useAuth } from "../auth";
import { useApi } from "../hooks";
import { Badge, Callout, Card, ErrorText, fmtDate } from "../components/ui";
import { ProviderKeyEditor } from "./Dashboard";

const ALL: Scope[] = ["skills:read", "tools:basic", "a2a:basic", "ai:invoke"];
type AdminUser = User & { keys: ApiKey[]; byok: string[] };

export function Admin() {
  const { user, loading } = useAuth();
  if (loading) return <div className="page"><p>Loading…</p></div>;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== "admin") return <div className="page"><Callout kind="warn">Admins only.</Callout></div>;
  return <AdminInner />;
}

function AdminInner() {
  const requests = useApi<{ requests: AccessRequest[] }>("/api/admin/requests?status=pending");
  const users = useApi<{ users: AdminUser[] }>("/api/admin/users");
  const providers = useApi<{ providerKeys: ProviderKey[] }>("/api/admin/providers");
  const usage = useApi<{ totals: { calls: number; inputTokens: number; outputTokens: number; credits: number } }>("/api/admin/usage");
  const reloadAll = () => (requests.reload(), users.reload(), usage.reload());
  return (
    <div className="page">
      <h1>Admin</h1>
      <div className="stats">
        <div className="stat"><span>Users</span><b>{users.data?.users.length ?? "—"}</b></div>
        <div className="stat"><span>Pending requests</span><b>{requests.data?.requests.length ?? "—"}</b></div>
        <div className="stat"><span>Hub model keys</span><b>{providers.data?.providerKeys.length ?? "—"}</b><small>fund AI credits</small></div>
        <div className="stat"><span>Calls</span><b>{usage.data?.totals.calls ?? "—"}</b><small>{usage.data?.totals.credits ?? 0} credits spent</small></div>
      </div>
      <PendingRequests requests={requests.data?.requests ?? []} onDone={reloadAll} hasHubKey={(providers.data?.providerKeys.length ?? 0) > 0} />
      <Users users={users.data?.users ?? []} onChange={reloadAll} />
      <Card title="Hub model providers">
        <p className="muted">Keys the hub uses for users who were granted AI credits (users with their own key use theirs). Encrypted at rest; never shown again.</p>
        <ProviderKeyEditor base="/api/admin/providers" keys={providers.data?.providerKeys ?? []} onSaved={providers.reload} />
      </Card>
    </div>
  );
}

function PendingRequests({ requests, onDone, hasHubKey }: { requests: AccessRequest[]; onDone: () => void; hasHubKey: boolean }) {
  const [credits, setCredits] = useState<Record<string, number>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const decide = async (r: AccessRequest, approve: boolean) => {
    setError(null);
    try {
      await api(`/api/admin/requests/${r.id}/decision`, {
        body: { approve, note: notes[r.id] || undefined, ...(r.kind === "credits" ? { credits: credits[r.id] ?? r.creditsRequested ?? 0 } : {}) },
      });
      onDone();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <Card title={<>Pending access requests {requests.length > 0 && <Badge tone="warn">{requests.length}</Badge>}</>}>
      {requests.length === 0 ? (
        <p className="muted">Nothing waiting.</p>
      ) : (
        <>
          {!hasHubKey && requests.some((r) => r.kind === "credits") && (
            <Callout kind="warn">No hub model key is configured, so granted credits can't be used yet. Add one under “Hub model providers”.</Callout>
          )}
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>User</th><th>Request</th><th>Reason</th><th>When</th><th>Decision</th></tr></thead>
              <tbody>
                {requests.map((r) => (
                  <tr key={r.id}>
                    <td>{r.userEmail}</td>
                    <td>
                      {r.kind === "scope" ? <code>{r.scope}</code> : (
                        <label className="field compact">
                          <span>credits</span>
                          <input type="number" min={0} value={credits[r.id] ?? r.creditsRequested ?? 0} onChange={(e) => setCredits({ ...credits, [r.id]: Number(e.target.value) })} />
                        </label>
                      )}
                    </td>
                    <td className="reason">{r.reason || <span className="muted">—</span>}</td>
                    <td>{fmtDate(r.createdAt)}</td>
                    <td className="actions">
                      <input className="note" placeholder="note (optional)" value={notes[r.id] ?? ""} onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })} />
                      <button className="btn sm" onClick={() => void decide(r, true)}>Approve</button>
                      <button className="btn-ghost sm danger" onClick={() => void decide(r, false)}>Deny</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <ErrorText error={error} />
    </Card>
  );
}

function Users({ users, onChange }: { users: AdminUser[]; onChange: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const patch = async (id: string, body: object) => {
    setError(null);
    try {
      await api(`/api/admin/users/${id}`, { method: "PATCH", body });
      onChange();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const revokeKey = async (id: string) => {
    if (!confirm("Revoke this key?")) return;
    await api(`/api/admin/keys/${id}`, { method: "DELETE" });
    onChange();
  };
  return (
    <Card title="Users">
      <ErrorText error={error} />
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>User</th><th>Role / status</th><th>Account scopes</th><th>Credits</th><th>Keys</th></tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>
                  <b>{u.email}</b>
                  <div className="muted small">joined {fmtDate(u.createdAt)}{u.byok.length ? ` · own keys: ${u.byok.join(", ")}` : ""}</div>
                </td>
                <td>
                  <select value={u.role} onChange={(e) => void patch(u.id, { role: e.target.value })}>
                    <option value="user">user</option>
                    <option value="admin">admin</option>
                  </select>{" "}
                  <select value={u.status} onChange={(e) => void patch(u.id, { status: e.target.value })}>
                    <option value="active">active</option>
                    <option value="suspended">suspended</option>
                  </select>
                </td>
                <td>
                  <div className="scopes">
                    {ALL.map((s) => (
                      <label key={s} className="check">
                        <input
                          type="checkbox"
                          checked={u.scopes.includes(s)}
                          onChange={(e) => void patch(u.id, { scopes: e.target.checked ? [...u.scopes, s] : u.scopes.filter((x) => x !== s) })}
                        />
                        <code>{s}</code>
                      </label>
                    ))}
                  </div>
                </td>
                <td>
                  <b>{u.aiCredits}</b>{" "}
                  <button className="btn-ghost sm" onClick={() => void patch(u.id, { addCredits: 50 })}>+50</button>
                  <button className="btn-ghost sm" onClick={() => void patch(u.id, { aiCredits: 0 })}>reset</button>
                </td>
                <td>
                  {u.keys.filter((k) => !k.revokedAt).map((k) => (
                    <div key={k.id} className="key-line">
                      <code>{k.prefix}…</code> {k.name}{" "}
                      <button className="btn-ghost sm danger" onClick={() => void revokeKey(k.id)}>revoke</button>
                    </div>
                  ))}
                  {u.keys.every((k) => k.revokedAt) && <span className="muted">none</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
