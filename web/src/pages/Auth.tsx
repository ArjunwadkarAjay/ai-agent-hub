import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router";
import { api, PROVIDERS, type Provider } from "../api";
import { useAuth } from "../auth";
import { useT } from "../i18n";
import { Button, Callout, Field, SecretReveal } from "../components/ui";

export function Login() {
  const { user, refresh } = useAuth();
  const nav = useNavigate();
  const t = useT();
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
      <form className="card form-grid" onSubmit={submit} noValidate={false}>
        <div>
          <h1>{t("auth.loginTitle")}</h1>
          <p className="muted">{t("auth.loginLead")}</p>
        </div>
        <Field label={t("auth.email")}>
          <input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" autoFocus />
        </Field>
        <Field label={t("auth.password")} error={error}>
          <input className="input" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" aria-invalid={!!error} />
        </Field>
        <Button variant="primary" size="lg" loading={busy} type="submit">{t("auth.loginButton")}</Button>
        <p className="muted small" style={{ margin: 0 }}>{t("auth.noAccount")} <Link to="/signup">{t("auth.signupLink")}</Link></p>
      </form>
    </div>
  );
}

type AiChoice = "none" | "byok" | "credits";

export function Signup() {
  const { refresh } = useAuth();
  const nav = useNavigate();
  const t = useT();
  const [form, setForm] = useState({ email: "", password: "", name: "" });
  const [ai, setAi] = useState<AiChoice>("none");
  const [provider, setProvider] = useState<Provider>("anthropic");
  const [providerKey, setProviderKey] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [credits, setCredits] = useState(100);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<{ secret: string; admin: boolean } | null>(null);
  const pwShort = touched && form.password.length > 0 && form.password.length < 8;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (form.password.length < 8) return;
    setBusy(true);
    setError(null);
    try {
      const body: Record<string, unknown> = { ...form };
      if (ai === "byok") Object.assign(body, { requestAi: true, reason, providerKey: { provider, apiKey: providerKey, ...(baseUrl ? { baseUrl } : {}) } });
      else if (ai === "credits") Object.assign(body, { requestCredits: credits, reason });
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
        <div className="card form-grid">
          <div>
            <h1>{t("auth.doneTitle")}</h1>
            <p className="muted">{t("auth.doneLead")}</p>
          </div>
          {created.admin && <Callout kind="ok">{t("auth.firstAdmin")}</Callout>}
          <SecretReveal secret={created.secret} />
          <p className="field-hint" style={{ margin: 0 }}>{t("keys.shownOnce")}</p>
          {ai !== "none" && !created.admin && <Callout>{t("auth.requestPending")}</Callout>}
          <div className="form-row">
            <Button variant="primary" onClick={() => nav("/docs/clients")}>{t("auth.connectTool")}</Button>
            <Button onClick={() => nav("/dashboard")}>{t("auth.goDashboard")}</Button>
          </div>
        </div>
      </div>
    );
  }

  const options: { value: AiChoice; title: string; body: string }[] = [
    { value: "none", title: t("auth.ai.none.title"), body: t("auth.ai.none.body") },
    { value: "byok", title: t("auth.ai.byok.title"), body: t("auth.ai.byok.body") },
    { value: "credits", title: t("auth.ai.credits.title"), body: t("auth.ai.credits.body") },
  ];

  return (
    <div className="auth">
      <form className="card form-grid" onSubmit={submit}>
        <div>
          <h1>{t("auth.signupTitle")}</h1>
          <p className="muted">{t("auth.signupLead")}</p>
        </div>
        <Field label={t("auth.name")} hint={t("common.optional")}>
          <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoComplete="name" />
        </Field>
        <Field label={t("auth.email")}>
          <input className="input" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} autoComplete="email" />
        </Field>
        <Field label={t("auth.password")} hint={t("auth.passwordHint")} error={pwShort ? t("auth.passwordShort") : null}>
          <input className="input" type="password" required value={form.password} aria-invalid={pwShort} onBlur={() => setTouched(true)} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="new-password" />
        </Field>

        <div className="field">
          <span className="field-label">{t("auth.aiTitle")}</span>
          <div className="option-cards" role="radiogroup" aria-label={t("auth.aiTitle")}>
            {options.map((o) => (
              <button key={o.value} type="button" role="radio" aria-checked={ai === o.value} className="option-card" onClick={() => setAi(o.value)}>
                <span className="radio-dot" />
                <span>
                  <b>{o.title}</b>
                  <span>{o.body}</span>
                </span>
              </button>
            ))}
          </div>
        </div>

        {ai === "byok" && (
          <>
            <Field label={t("providers.provider")}>
              <select className="input" value={provider} onChange={(e) => setProvider(e.target.value as Provider)}>
                {PROVIDERS.map((p) => <option key={p} value={p}>{t(`providers.names.${p}`)}</option>)}
              </select>
            </Field>
            <Field label={t("providers.apiKey")} hint={t("providers.storedEncrypted")}>
              <input className="input" type="password" required value={providerKey} onChange={(e) => setProviderKey(e.target.value)} autoComplete="off" />
            </Field>
            {provider === "openai" && (
              <Field label={t("providers.baseUrl")} hint={t("providers.baseUrlHint")}>
                <input className="input" type="url" placeholder="https://openrouter.ai/api/v1" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} />
              </Field>
            )}
          </>
        )}
        {ai === "credits" && (
          <Field label={t("auth.creditsRequested")} hint={t("common.creditExplain")}>
            <input className="input" type="number" min={1} max={100000} value={credits} onChange={(e) => setCredits(Number(e.target.value))} />
          </Field>
        )}
        {ai !== "none" && (
          <Field label={t("auth.reason")} hint={t("auth.reasonHint")}>
            <textarea className="input" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
        )}
        {error && <Callout kind="warn">{error}</Callout>}
        <Button variant="primary" size="lg" loading={busy} type="submit">{t("auth.signupButton")}</Button>
        <p className="muted small" style={{ margin: 0 }}>{t("auth.haveAccount")} <Link to="/login">{t("auth.loginLink")}</Link></p>
      </form>
    </div>
  );
}
