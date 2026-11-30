import { useState, type FormEvent } from "react";
import { Link, Navigate, NavLink, Outlet } from "react-router";
import { Activity, Bot, CircleCheck, Circle, KeyRound, LayoutDashboard, Pencil, Plus, Trash2 } from "lucide-react";
import { api, PROVIDERS, type AccessRequest, type ApiKey, type Provider, type ProviderKey, type Scope } from "../api";
import { useAuth } from "../auth";
import { useApi } from "../hooks";
import { useI18n } from "../i18n";
import { Badge, Button, Callout, Card, Dialog, EmptyState, Field, Rich, ScopeChips, SecretReveal, Segmented, SkeletonRows, StatusBadge, useConfirm, useToast } from "../components/ui";

export function DashboardLayout() {
  const { user, loading } = useAuth();
  const { t } = useI18n();
  if (loading) return <div className="page"><SkeletonRows rows={4} /></div>;
  if (!user) return <Navigate to="/login" replace />;
  return (
    <div className="page with-sidenav">
      <nav className="sidenav" aria-label={t("nav.dashboard")}>
        <div className="sidenav-group">{t("nav.dashboard")}</div>
        <NavLink to="/dashboard" end><LayoutDashboard size={16} />{t("dash.nav.overview")}</NavLink>
        <NavLink to="/dashboard/keys"><KeyRound size={16} />{t("dash.nav.keys")}</NavLink>
        <NavLink to="/dashboard/ai"><Bot size={16} />{t("dash.nav.ai")}</NavLink>
        <NavLink to="/dashboard/usage"><Activity size={16} />{t("dash.nav.usage")}</NavLink>
      </nav>
      <div style={{ minWidth: 0 }}>
        <Outlet />
      </div>
    </div>
  );
}

export function DashOverview() {
  const { user, ai } = useAuth();
  const { t, fmtNumber } = useI18n();
  const keys = useApi<{ keys: ApiKey[] }>("/api/account/keys");
  const usage = useApi<{ totals: { calls: number } }>("/api/account/usage");
  if (!user) return null;
  const activeKeys = keys.data?.keys.filter((k) => !k.revokedAt) ?? [];
  const hasAi = user.scopes.includes("ai:invoke");
  const keyWithAi = activeKeys.some((k) => k.scopes.includes("ai:invoke"));
  const steps = [
    { done: activeKeys.length > 0, key: "createKey", to: "/dashboard/keys" },
    { done: (usage.data?.totals.calls ?? 0) > 0, key: "connect", to: "/docs/clients" },
    { done: hasAi, key: "requestAi", to: "/dashboard/ai" },
    { done: keyWithAi, key: "aiKey", to: "/dashboard/keys" },
  ];
  const done = steps.filter((s) => s.done).length;
  return (
    <>
      <div className="page-head">
        <div>
          <h1>{t("dash.welcome", { name: user.name || user.email.split("@")[0] })}</h1>
          <p>{user.email} · {user.role === "admin" ? t("roles.admin") : t("roles.user")}</p>
        </div>
      </div>
      <div className="stats">
        <div className="stat"><span>{t("dash.stats.keys")}</span><b>{fmtNumber(activeKeys.length)}</b><small>{t("dash.stats.active")}</small></div>
        <div className="stat"><span>{t("dash.stats.access")}</span><b>{hasAi ? t("dash.stats.aiOn") : t("dash.stats.free")}</b><small>{t("dash.stats.scopes", { n: user.scopes.length })}</small></div>
        <div className="stat"><span>{t("dash.stats.credits")}</span><b>{fmtNumber(user.aiCredits)}</b><small>{t("common.creditExplain")}</small></div>
        <div className="stat"><span>{t("dash.stats.ownKeys")}</span><b>{fmtNumber(ai?.byok.length ?? 0)}</b><small>{ai?.byok.length ? ai.byok.map((p) => t(`providers.short.${p}`)).join(", ") : t("common.none")}</small></div>
      </div>
      <Card title={t("dash.checklist.title")} desc={t("dash.checklist.progress", { done, total: steps.length })}>
        <ul className="checklist">
          {steps.map((s) => (
            <li key={s.key} className={s.done ? "done" : ""}>
              {s.done ? <CircleCheck size={20} className="check-icon" /> : <Circle size={20} className="check-icon" />}
              <div>
                <b>{t(`dash.checklist.${s.key}.title`)}</b>
                <small>{t(`dash.checklist.${s.key}.body`)}</small>
              </div>
              {!s.done && <Link to={s.to} className="btn sm">{t("common.go")}</Link>}
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}

const EXPIRY = ["never", "30", "90", "365"] as const;

export function DashKeys() {
  const { user } = useAuth();
  const { t, fmtDate } = useI18n();
  const toast = useToast();
  const confirm = useConfirm();
  const { data, reload } = useApi<{ keys: ApiKey[] }>("/api/account/keys");
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [scopes, setScopes] = useState<Scope[]>([]);
  const [expiry, setExpiry] = useState<(typeof EXPIRY)[number]>("never");
  const [busy, setBusy] = useState(false);
  const [secret, setSecret] = useState<string | null>(null);
  const [editing, setEditing] = useState<ApiKey | null>(null);
  const [editScopes, setEditScopes] = useState<Scope[]>([]);
  if (!user) return null;

  const openCreate = () => {
    setName("");
    setScopes(user.scopes.filter((s) => s !== "ai:invoke"));
    setExpiry("never");
    setCreating(true);
  };
  const create = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await api<{ secret: string }>("/api/account/keys", { body: { name, scopes, ...(expiry !== "never" ? { expiresInDays: Number(expiry) } : {}) } });
      setCreating(false);
      setSecret(r.secret);
      reload();
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };
  const revoke = async (k: ApiKey) => {
    if (!(await confirm({ title: t("keys.revokeTitle", { name: k.name }), body: t("keys.revokeBody"), confirm: t("keys.revoke"), danger: true }))) return;
    await api(`/api/account/keys/${k.id}`, { method: "DELETE" });
    toast(t("keys.revoked"));
    reload();
  };
  const saveScopes = async () => {
    if (!editing) return;
    try {
      await api(`/api/account/keys/${editing.id}`, { method: "PATCH", body: { scopes: editScopes } });
      toast(t("common.saved"));
      setEditing(null);
      reload();
    } catch (err) {
      toast((err as Error).message, "error");
    }
  };
  const statusOf = (k: ApiKey) => (k.revokedAt ? "revoked" : k.expiresAt && Date.parse(k.expiresAt) < Date.now() ? "expired" : "active");

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{t("dash.nav.keys")}</h1>
          <p>{t("keys.lead")}</p>
        </div>
        <Button variant="primary" icon={<Plus size={16} />} onClick={openCreate}>{t("keys.new")}</Button>
      </div>
      <Card flush>
        {!data ? <div style={{ padding: "1.25rem" }}><SkeletonRows /></div> : data.keys.length === 0 ? (
          <EmptyState title={t("keys.emptyTitle")}><p>{t("keys.emptyBody")}</p><Button variant="primary" onClick={openCreate}>{t("keys.new")}</Button></EmptyState>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>{t("keys.name")}</th><th>{t("keys.scopes")}</th><th>{t("keys.lastUsed")}</th><th>{t("keys.expires")}</th><th>{t("keys.status")}</th><th /></tr></thead>
              <tbody>
                {data.keys.map((k) => {
                  const st = statusOf(k);
                  return (
                    <tr key={k.id} className={st !== "active" ? "dim" : ""}>
                      <td><b>{k.name}</b><div><code className="small">{k.prefix}…</code></div></td>
                      <td><div className="chips">{k.scopes.map((s) => <Badge key={s} plain mono tone={!user.scopes.includes(s) ? "bad" : s === "ai:invoke" ? "accent" : "neutral"}>{s}</Badge>)}</div></td>
                      <td className="small">{fmtDate(k.lastUsedAt)}</td>
                      <td className="small">{k.expiresAt ? fmtDate(k.expiresAt) : t("keys.never")}</td>
                      <td><StatusBadge status={st} /></td>
                      <td className="end">
                        {st === "active" && (
                          <>
                            <Button size="sm" variant="ghost" iconOnly icon={<Pencil size={15} />} title={t("keys.editScopes")} onClick={() => (setEditing(k), setEditScopes(k.scopes))}>{t("keys.editScopes")}</Button>
                            <Button size="sm" variant="ghost" className="danger" iconOnly icon={<Trash2 size={15} />} title={t("keys.revoke")} onClick={() => void revoke(k)}>{t("keys.revoke")}</Button>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <p className="field-hint" style={{ marginTop: 12 }}><Rich text={t("keys.effective")} /></p>

      <Dialog
        open={creating}
        onClose={() => setCreating(false)}
        title={t("keys.new")}
        desc={t("keys.newDesc")}
        footer={<><Button onClick={() => setCreating(false)}>{t("common.cancel")}</Button><Button variant="primary" loading={busy} type="submit" form="new-key">{t("keys.create")}</Button></>}
      >
        <form id="new-key" className="form-grid" onSubmit={create}>
          <Field label={t("keys.name")} hint={t("keys.nameHint")}>
            <input className="input" required maxLength={60} autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="laptop-claude-code" />
          </Field>
          <div className="field">
            <span className="field-label">{t("keys.scopes")}</span>
            <ScopeChips held={user.scopes} value={scopes} onChange={setScopes} label={t("keys.scopes")} />
            {!user.scopes.includes("ai:invoke") && <span className="field-hint">{t("keys.aiLocked")} <Link to="/dashboard/ai">{t("keys.requestAi")}</Link></span>}
          </div>
          <div className="field">
            <span className="field-label">{t("keys.expires")}</span>
            <Segmented label={t("keys.expires")} value={expiry} onChange={setExpiry} options={EXPIRY.map((v) => ({ value: v, label: v === "never" ? t("keys.never") : t("keys.days", { n: v }) }))} />
          </div>
        </form>
      </Dialog>

      <Dialog
        open={!!secret}
        onClose={() => setSecret(null)}
        title={t("keys.createdTitle")}
        desc={t("keys.shownOnce")}
        footer={<><Link className="btn" to="/docs/clients">{t("auth.connectTool")}</Link><Button variant="primary" onClick={() => setSecret(null)}>{t("keys.copiedIt")}</Button></>}
      >
        {secret && <SecretReveal secret={secret} />}
      </Dialog>

      <Dialog
        open={!!editing}
        onClose={() => setEditing(null)}
        title={t("keys.editTitle", { name: editing?.name ?? "" })}
        desc={t("keys.editDesc")}
        footer={<><Button onClick={() => setEditing(null)}>{t("common.cancel")}</Button><Button variant="primary" onClick={() => void saveScopes()}>{t("common.save")}</Button></>}
      >
        <ScopeChips held={user.scopes} value={editScopes} onChange={setEditScopes} label={t("keys.scopes")} />
      </Dialog>
    </>
  );
}

export function DashAi() {
  const { user, refresh } = useAuth();
  const { t, fmtDate } = useI18n();
  const toast = useToast();
  const reqs = useApi<{ requests: AccessRequest[] }>("/api/account/access-requests");
  const pks = useApi<{ providerKeys: ProviderKey[] }>("/api/account/provider-keys");
  const [kind, setKind] = useState<"scope" | "credits">("scope");
  const [credits, setCredits] = useState(100);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  if (!user) return null;
  const hasAi = user.scopes.includes("ai:invoke");
  const effectiveKind = hasAi ? "credits" : kind;
  const pending = reqs.data?.requests.filter((r) => r.status === "pending") ?? [];

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api("/api/account/access-requests", { body: effectiveKind === "scope" ? { kind: "scope", scope: "ai:invoke", reason } : { kind: "credits", credits, reason } });
      toast(t("ai.requestSent"));
      setReason("");
      reqs.reload();
      void refresh();
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{t("dash.nav.ai")}</h1>
          <p>{t("ai.lead")}</p>
        </div>
        {hasAi ? <Badge tone="ok">{t("ai.enabled")}</Badge> : pending.length ? <Badge tone="warn">{t("ai.pending")}</Badge> : <Badge>{t("ai.notEnabled")}</Badge>}
      </div>
      {hasAi && <Callout kind="ok"><Rich text={t("ai.enabledHint")} /> <Link to="/dashboard/keys">{t("dash.nav.keys")} →</Link></Callout>}

      <Card title={t("ai.requestTitle")} desc={hasAi ? t("ai.requestMoreDesc") : t("ai.requestDesc")}>
        <form className="form-grid" onSubmit={submit}>
          {!hasAi && (
            <div className="option-cards" role="radiogroup" aria-label={t("ai.requestTitle")}>
              {(["scope", "credits"] as const).map((k) => (
                <button key={k} type="button" role="radio" aria-checked={kind === k} className="option-card" onClick={() => setKind(k)}>
                  <span className="radio-dot" />
                  <span><b>{t(`ai.kinds.${k}.title`)}</b><span>{t(`ai.kinds.${k}.body`)}</span></span>
                </button>
              ))}
            </div>
          )}
          <div className="form-row">
            {effectiveKind === "credits" && (
              <Field label={t("ai.credits")} hint={t("common.creditExplain")} className="">
                <input className="input" type="number" min={1} value={credits} onChange={(e) => setCredits(Number(e.target.value))} />
              </Field>
            )}
            <Field label={t("auth.reason")} hint={t("auth.reasonHint")}>
              <input className="input" value={reason} onChange={(e) => setReason(e.target.value)} />
            </Field>
            <Button variant="primary" loading={busy} type="submit">{t("ai.send")}</Button>
          </div>
        </form>
        {reqs.data && reqs.data.requests.length > 0 && (
          <div className="table-wrap" style={{ marginTop: "1.25rem" }}>
            <table className="table">
              <thead><tr><th>{t("ai.requested")}</th><th>{t("ai.what")}</th><th>{t("keys.status")}</th><th>{t("ai.note")}</th></tr></thead>
              <tbody>
                {reqs.data.requests.map((r) => (
                  <tr key={r.id}>
                    <td className="small">{fmtDate(r.createdAt)}</td>
                    <td>{r.kind === "scope" ? <code>{r.scope}</code> : t("ai.nCredits", { n: r.creditsRequested ?? 0 })}</td>
                    <td><StatusBadge status={r.status} /></td>
                    <td className="small">{r.note ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title={t("providers.byokTitle")} desc={t("providers.byokDesc")}>
        <ProviderKeyEditor base="/api/account/provider-keys" keys={pks.data?.providerKeys} onSaved={() => (pks.reload(), void refresh())} />
      </Card>
    </>
  );
}

export function ProviderKeyEditor({ base, keys, onSaved }: { base: string; keys: ProviderKey[] | undefined; onSaved: () => void }) {
  const { t, fmtDate } = useI18n();
  const toast = useToast();
  const confirm = useConfirm();
  const [open, setOpen] = useState<Provider | null>(null);
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [model, setModel] = useState("");
  const [busy, setBusy] = useState(false);
  const byProvider = new Map((keys ?? []).map((k) => [k.provider, k]));

  const edit = (p: Provider) => {
    const k = byProvider.get(p);
    setApiKey("");
    setBaseUrl(k?.baseUrl ?? "");
    setModel(k?.model ?? "");
    setOpen(p);
  };
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!open) return;
    setBusy(true);
    try {
      await api(`${base}/${open}`, { method: "PUT", body: { apiKey, ...(baseUrl ? { baseUrl } : {}), ...(model ? { model } : {}) } });
      toast(t("common.saved"));
      setOpen(null);
      onSaved();
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };
  const remove = async (p: Provider) => {
    if (!(await confirm({ title: t("providers.removeTitle", { provider: t(`providers.short.${p}`) }), body: t("providers.removeBody"), confirm: t("common.remove"), danger: true }))) return;
    await api(`${base}/${p}`, { method: "DELETE" });
    toast(t("common.removed"));
    onSaved();
  };

  if (!keys) return <SkeletonRows />;
  return (
    <>
      <div className="table-wrap">
        <table className="table">
          <tbody>
            {PROVIDERS.map((p) => {
              const k = byProvider.get(p);
              return (
                <tr key={p}>
                  <td><b>{t(`providers.names.${p}`)}</b>{k && <div className="small muted">{t("providers.model")}: {k.model ?? t("providers.default")}{k.baseUrl ? ` · ${k.baseUrl}` : ""}</div>}</td>
                  <td>{k ? <span className="small"><code>…{k.last4}</code> · {fmtDate(k.createdAt)}</span> : <span className="muted small">{t("providers.notSet")}</span>}</td>
                  <td className="end">
                    <Button size="sm" onClick={() => edit(p)}>{k ? t("providers.replace") : t("providers.add")}</Button>{" "}
                    {k && <Button size="sm" variant="ghost" className="danger" iconOnly icon={<Trash2 size={15} />} onClick={() => void remove(p)}>{t("common.remove")}</Button>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Dialog
        open={!!open}
        onClose={() => setOpen(null)}
        title={open ? t(`providers.names.${open}`) : ""}
        desc={t("providers.storedEncrypted")}
        footer={<><Button onClick={() => setOpen(null)}>{t("common.cancel")}</Button><Button variant="primary" loading={busy} type="submit" form="provider-key">{t("common.save")}</Button></>}
      >
        <form id="provider-key" className="form-grid" onSubmit={save}>
          <Field label={t("providers.apiKey")}>
            <input className="input" type="password" required minLength={8} autoFocus value={apiKey} onChange={(e) => setApiKey(e.target.value)} autoComplete="off" />
          </Field>
          <Field label={t("providers.model")} hint={t("providers.modelHint")}>
            <input className="input" value={model} onChange={(e) => setModel(e.target.value)} placeholder={t("providers.default")} />
          </Field>
          {open === "openai" && (
            <Field label={t("providers.baseUrl")} hint={t("providers.baseUrlHint")}>
              <input className="input" type="url" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="https://api.openai.com/v1" />
            </Field>
          )}
        </form>
      </Dialog>
    </>
  );
}

export function DashUsage() {
  const { t, fmtNumber, fmtDate } = useI18n();
  const { data } = useApi<{
    totals: { calls: number; inputTokens: number; outputTokens: number; credits: number };
    byAction: { channel: string; action: string; calls: number }[];
    recent: { id: number; channel: string; action: string; ok: number; created_at: string }[];
  }>("/api/account/usage");
  return (
    <>
      <div className="page-head"><div><h1>{t("dash.nav.usage")}</h1><p>{t("usage.lead")}</p></div></div>
      {!data ? <SkeletonRows rows={4} /> : (
        <>
          <div className="stats">
            <div className="stat"><span>{t("usage.calls")}</span><b>{fmtNumber(data.totals.calls)}</b></div>
            <div className="stat"><span>{t("usage.tokens")}</span><b>{fmtNumber(data.totals.inputTokens + data.totals.outputTokens)}</b></div>
            <div className="stat"><span>{t("usage.credits")}</span><b>{fmtNumber(data.totals.credits)}</b></div>
          </div>
          <Card title={t("usage.byAction")} flush>
            {data.byAction.length === 0 ? <EmptyState title={t("usage.emptyTitle")}><p>{t("usage.emptyBody")}</p><Link className="btn" to="/docs/clients">{t("auth.connectTool")}</Link></EmptyState> : (
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th>{t("usage.channel")}</th><th>{t("usage.action")}</th><th className="end">{t("usage.calls")}</th></tr></thead>
                  <tbody>{data.byAction.map((r) => <tr key={r.channel + r.action}><td><Badge plain mono>{r.channel}</Badge></td><td><code>{r.action}</code></td><td className="end">{fmtNumber(r.calls)}</td></tr>)}</tbody>
                </table>
              </div>
            )}
          </Card>
          {data.recent.length > 0 && (
            <Card title={t("usage.recent")} flush>
              <div className="table-wrap">
                <table className="table">
                  <tbody>{data.recent.map((r) => <tr key={r.id}><td className="small">{fmtDate(r.created_at)}</td><td><Badge plain mono>{r.channel}</Badge></td><td><code>{r.action}</code></td><td className="end">{r.ok ? <Badge tone="ok">{t("usage.ok")}</Badge> : <Badge tone="bad">{t("usage.failed")}</Badge>}</td></tr>)}</tbody>
                </table>
              </div>
            </Card>
          )}
        </>
      )}
    </>
  );
}
