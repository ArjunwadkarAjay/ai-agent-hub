import { useMemo, useState } from "react";
import { Navigate, NavLink, Outlet } from "react-router";
import { Check, Inbox, Minus, Plus, Search, Server, Users, X } from "lucide-react";
import { api, type AccessRequest, type ApiKey, type ProviderKey, type Scope, type User } from "../api";
import { useAuth } from "../auth";
import { useApi } from "../hooks";
import { useI18n } from "../i18n";
import { Badge, Button, Callout, Card, Dialog, EmptyState, Field, ScopeChips, SkeletonRows, StatusBadge, useConfirm, useToast, ALL_SCOPES } from "../components/ui";
import { ProviderKeyEditor } from "./Dashboard";

type AdminUser = User & { keys: ApiKey[]; byok: string[] };

export function AdminLayout() {
  const { user, loading } = useAuth();
  const { t } = useI18n();
  const pending = useApi<{ requests: AccessRequest[] }>(user?.role === "admin" ? "/api/admin/requests?status=pending" : null);
  if (loading) return <div className="page"><SkeletonRows rows={4} /></div>;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== "admin") return <div className="page"><Callout kind="warn">{t("admin.only")}</Callout></div>;
  const count = pending.data?.requests.length ?? 0;
  return (
    <div className="page with-sidenav">
      <nav className="sidenav" aria-label={t("nav.admin")}>
        <div className="sidenav-group">{t("nav.admin")}</div>
        <NavLink to="/admin" end><Inbox size={16} />{t("admin.nav.requests")}{count > 0 && <span className="count"><Badge tone="warn" plain>{count}</Badge></span>}</NavLink>
        <NavLink to="/admin/users"><Users size={16} />{t("admin.nav.users")}</NavLink>
        <NavLink to="/admin/providers"><Server size={16} />{t("admin.nav.providers")}</NavLink>
      </nav>
      <div style={{ minWidth: 0 }}>
        <Outlet context={{ reloadCount: pending.reload }} />
      </div>
    </div>
  );
}

function CreditStepper({ value, onChange, label }: { value: number; onChange: (n: number) => void; label: string }) {
  return (
    <span className="stepper-input" role="group" aria-label={label}>
      <button type="button" aria-label="-" onClick={() => onChange(Math.max(0, value - 10))}><Minus size={13} /></button>
      <input type="number" min={0} value={value} aria-label={label} onChange={(e) => onChange(Math.max(0, Number(e.target.value)))} />
      <button type="button" aria-label="+" onClick={() => onChange(value + 10)}><Plus size={13} /></button>
    </span>
  );
}

export function AdminRequests() {
  const { t, fmtDate, fmtNumber } = useI18n();
  const toast = useToast();
  const requests = useApi<{ requests: AccessRequest[] }>("/api/admin/requests?status=pending");
  const providers = useApi<{ providerKeys: ProviderKey[] }>("/api/admin/providers");
  const usage = useApi<{ totals: { calls: number; credits: number } }>("/api/admin/usage");
  const users = useApi<{ users: AdminUser[] }>("/api/admin/users");
  const [credits, setCredits] = useState<Record<string, number>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const hasHubKey = (providers.data?.providerKeys.length ?? 0) > 0;

  const decide = async (r: AccessRequest, approve: boolean) => {
    setBusy(r.id + approve);
    try {
      await api(`/api/admin/requests/${r.id}/decision`, {
        body: { approve, note: notes[r.id] || undefined, ...(r.kind === "credits" ? { credits: credits[r.id] ?? r.creditsRequested ?? 0 } : {}) },
      });
      toast(approve ? t("admin.approved", { email: r.userEmail ?? "" }) : t("admin.denied", { email: r.userEmail ?? "" }));
      requests.reload();
      users.reload();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(null);
    }
  };

  const list = requests.data?.requests;
  return (
    <>
      <div className="page-head"><div><h1>{t("admin.nav.requests")}</h1><p>{t("admin.requestsLead")}</p></div></div>
      <div className="stats">
        <div className="stat"><span>{t("admin.stats.pending")}</span><b>{list ? fmtNumber(list.length) : "—"}</b></div>
        <div className="stat"><span>{t("admin.stats.users")}</span><b>{users.data ? fmtNumber(users.data.users.length) : "—"}</b></div>
        <div className="stat"><span>{t("admin.stats.hubKeys")}</span><b>{providers.data ? fmtNumber(providers.data.providerKeys.length) : "—"}</b><small>{t("admin.stats.hubKeysHint")}</small></div>
        <div className="stat"><span>{t("usage.calls")}</span><b>{usage.data ? fmtNumber(usage.data.totals.calls) : "—"}</b><small>{t("admin.stats.creditsSpent", { n: usage.data?.totals.credits ?? 0 })}</small></div>
      </div>
      {!hasHubKey && list?.some((r) => r.kind === "credits") && <Callout kind="warn">{t("admin.noHubKey")}</Callout>}
      <Card flush>
        {!list ? <div style={{ padding: "1.25rem" }}><SkeletonRows /></div> : list.length === 0 ? (
          <EmptyState title={t("admin.noPendingTitle")}><p>{t("admin.noPendingBody")}</p></EmptyState>
        ) : (
          list.map((r) => (
            <div key={r.id} className="request-card">
              <div style={{ minWidth: 0 }}>
                <div className="user-cell">
                  <span className="avatar">{(r.userEmail ?? "?")[0]}</span>
                  <div>
                    <b>{r.userEmail}</b>
                    <span className="meta">
                      {r.kind === "scope" ? <>{t("admin.wants")} <code>{r.scope}</code></> : t("admin.wantsCredits", { n: r.creditsRequested ?? 0 })} · {fmtDate(r.createdAt)}
                    </span>
                  </div>
                </div>
                {r.reason && <blockquote>{r.reason}</blockquote>}
              </div>
              <div className="request-actions">
                {r.kind === "credits" && <CreditStepper label={t("ai.credits")} value={credits[r.id] ?? r.creditsRequested ?? 0} onChange={(n) => setCredits({ ...credits, [r.id]: n })} />}
                <input className="input" style={{ height: 30, width: 160, fontSize: "0.85rem" }} placeholder={t("admin.notePlaceholder")} value={notes[r.id] ?? ""} onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })} aria-label={t("ai.note")} />
                <Button size="sm" className="danger" icon={<X size={14} />} loading={busy === r.id + "false"} onClick={() => void decide(r, false)}>{t("admin.deny")}</Button>
                <Button size="sm" variant="primary" icon={<Check size={14} />} loading={busy === r.id + "true"} onClick={() => void decide(r, true)}>{t("admin.approve")}</Button>
              </div>
            </div>
          ))
        )}
      </Card>
    </>
  );
}

export function AdminUsers() {
  const { user: me } = useAuth();
  const { t, fmtDate, fmtNumber } = useI18n();
  const toast = useToast();
  const confirm = useConfirm();
  const users = useApi<{ users: AdminUser[] }>("/api/admin/users");
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<AdminUser | null>(null);
  const [draft, setDraft] = useState<{ role: User["role"]; status: User["status"]; scopes: Scope[]; aiCredits: number } | null>(null);
  const [busy, setBusy] = useState(false);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (users.data?.users ?? []).filter((u) => !s || u.email.includes(s) || u.name.toLowerCase().includes(s));
  }, [users.data, q]);

  const open = (u: AdminUser) => {
    setEditing(u);
    setDraft({ role: u.role, status: u.status, scopes: u.scopes, aiCredits: u.aiCredits });
  };
  const save = async () => {
    if (!editing || !draft) return;
    setBusy(true);
    try {
      await api(`/api/admin/users/${editing.id}`, { method: "PATCH", body: draft });
      toast(t("common.saved"));
      setEditing(null);
      users.reload();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };
  const revokeKey = async (k: ApiKey) => {
    if (!(await confirm({ title: t("keys.revokeTitle", { name: k.name }), body: t("keys.revokeBody"), confirm: t("keys.revoke"), danger: true }))) return;
    await api(`/api/admin/keys/${k.id}`, { method: "DELETE" });
    toast(t("keys.revoked"));
    users.reload();
    setEditing((e) => (e ? { ...e, keys: e.keys.map((x) => (x.id === k.id ? { ...x, revokedAt: new Date().toISOString() } : x)) } : e));
  };

  return (
    <>
      <div className="page-head"><div><h1>{t("admin.nav.users")}</h1><p>{t("admin.usersLead")}</p></div></div>
      <Card flush>
        <div className="toolbar" style={{ paddingTop: "1rem" }}>
          <div className="input-wrap">
            <Search size={15} />
            <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("admin.searchUsers")} aria-label={t("admin.searchUsers")} />
          </div>
          <span className="muted small">{t("admin.userCount", { count: list.length })}</span>
        </div>
        {!users.data ? <div style={{ padding: "0 1.25rem 1.25rem" }}><SkeletonRows /></div> : list.length === 0 ? <EmptyState title={t("admin.noUsers")} /> : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>{t("admin.user")}</th><th>{t("admin.role")}</th><th>{t("keys.status")}</th><th>{t("keys.scopes")}</th><th className="end">{t("dash.stats.credits")}</th><th className="end">{t("dash.stats.keys")}</th></tr></thead>
              <tbody>
                {list.map((u) => (
                  <tr key={u.id} className="clickable" tabIndex={0} onClick={() => open(u)} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), open(u))}>
                    <td>
                      <div className="user-cell">
                        <span className="avatar">{u.email[0]}</span>
                        <div><b>{u.email}</b><span className="small muted">{t("admin.joined", { date: fmtDate(u.createdAt) })}</span></div>
                      </div>
                    </td>
                    <td>{u.role === "admin" ? <Badge tone="accent">{t("roles.admin")}</Badge> : <Badge plain>{t("roles.user")}</Badge>}</td>
                    <td><StatusBadge status={u.status} /></td>
                    <td><span className="small">{u.scopes.includes("ai:invoke") ? <Badge tone="accent" mono plain>ai:invoke</Badge> : t("dash.stats.free")}</span></td>
                    <td className="end">{fmtNumber(u.aiCredits)}</td>
                    <td className="end">{fmtNumber(u.keys.filter((k) => !k.revokedAt).length)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Dialog
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing?.email}
        desc={editing ? t("admin.joined", { date: fmtDate(editing.createdAt) }) + (editing.byok.length ? ` · ${t("admin.ownKeys")}: ${editing.byok.join(", ")}` : "") : ""}
        footer={<><Button onClick={() => setEditing(null)}>{t("common.cancel")}</Button><Button variant="primary" loading={busy} onClick={() => void save()}>{t("common.save")}</Button></>}
      >
        {editing && draft && (
          <>
            {editing.id === me?.id && <Callout>{t("admin.selfNote")}</Callout>}
            <div className="form-row">
              <Field label={t("admin.role")}>
                <select className="input" value={draft.role} disabled={editing.id === me?.id} onChange={(e) => setDraft({ ...draft, role: e.target.value as User["role"], scopes: e.target.value === "admin" ? ALL_SCOPES : draft.scopes })}>
                  <option value="user">{t("roles.user")}</option>
                  <option value="admin">{t("roles.admin")}</option>
                </select>
              </Field>
              <Field label={t("keys.status")}>
                <select className="input" value={draft.status} disabled={editing.id === me?.id} onChange={(e) => setDraft({ ...draft, status: e.target.value as User["status"] })}>
                  <option value="active">{t("status.active")}</option>
                  <option value="suspended">{t("status.suspended")}</option>
                </select>
              </Field>
            </div>
            <div className="field">
              <span className="field-label">{t("admin.accountScopes")}</span>
              <ScopeChips held={ALL_SCOPES} value={draft.scopes} onChange={(s) => setDraft({ ...draft, scopes: s })} label={t("admin.accountScopes")} />
            </div>
            <div className="field">
              <span className="field-label">{t("dash.stats.credits")}</span>
              <span><CreditStepper label={t("dash.stats.credits")} value={draft.aiCredits} onChange={(n) => setDraft({ ...draft, aiCredits: n })} /></span>
            </div>
            <div className="field">
              <span className="field-label">{t("dash.nav.keys")}</span>
              {editing.keys.filter((k) => !k.revokedAt).length === 0 ? <span className="muted small">{t("common.none")}</span> : (
                <div className="table-wrap">
                  <table className="table">
                    <tbody>
                      {editing.keys.filter((k) => !k.revokedAt).map((k) => (
                        <tr key={k.id}>
                          <td><b>{k.name}</b> <code className="small">{k.prefix}…</code></td>
                          <td className="end"><Button size="sm" className="danger" onClick={() => void revokeKey(k)}>{t("keys.revoke")}</Button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </Dialog>
    </>
  );
}

export function AdminProviders() {
  const { t } = useI18n();
  const providers = useApi<{ providerKeys: ProviderKey[] }>("/api/admin/providers");
  return (
    <>
      <div className="page-head"><div><h1>{t("admin.nav.providers")}</h1><p>{t("admin.providersLead")}</p></div></div>
      <Card>
        <ProviderKeyEditor base="/api/admin/providers" keys={providers.data?.providerKeys} onSaved={providers.reload} />
      </Card>
    </>
  );
}
