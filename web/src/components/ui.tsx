import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { Check, CircleCheck, Copy, Eye, EyeOff, Info, Loader2, TriangleAlert, X, Inbox } from "lucide-react";
import { useT } from "../i18n";
import { SCOPE_INFO, type Scope } from "../api";

/* ---------------- Button ---------------- */
type BtnVariant = "primary" | "secondary" | "ghost" | "danger" | "danger-solid";
export function Button({
  variant = "secondary",
  size,
  loading,
  icon,
  iconOnly,
  children,
  className = "",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: "sm" | "lg"; loading?: boolean; icon?: ReactNode; iconOnly?: boolean }) {
  const cls = ["btn", variant !== "secondary" && variant, size, iconOnly && "icon-only", className].filter(Boolean).join(" ");
  return (
    <button className={cls} disabled={loading || rest.disabled} aria-busy={loading || undefined} {...rest}>
      {loading ? <Loader2 size={15} className="icon spin" /> : icon}
      {iconOnly ? <span className="sr-only">{children}</span> : children}
    </button>
  );
}

/* ---------------- Field ---------------- */
export function Field({ label, hint, error, children, className = "" }: { label: ReactNode; hint?: ReactNode; error?: string | null; children: ReactNode; className?: string }) {
  return (
    <label className={`field ${className}`}>
      <span className="field-label">{label}</span>
      {children}
      {error ? <span className="field-error">{error}</span> : hint ? <span className="field-hint">{hint}</span> : null}
    </label>
  );
}

/* ---------------- Callout / Badge / Card / Empty / Skeleton ---------------- */
export function Callout({ kind = "info", children }: { kind?: "info" | "warn" | "ok"; children: ReactNode }) {
  const Icon = kind === "warn" ? TriangleAlert : kind === "ok" ? CircleCheck : Info;
  return (
    <div className={`callout ${kind}`} role={kind === "warn" ? "alert" : undefined}>
      <Icon size={16} className="icon" />
      <div>{children}</div>
    </div>
  );
}

export function Badge({ children, tone = "neutral", plain, mono }: { children: ReactNode; tone?: "neutral" | "ok" | "warn" | "bad" | "accent"; plain?: boolean; mono?: boolean }) {
  return <span className={["badge", tone, plain && "plain", mono && "mono"].filter(Boolean).join(" ")}>{children}</span>;
}

export function StatusBadge({ status }: { status: string }) {
  const t = useT();
  const tone = ({ approved: "ok", active: "ok", pending: "warn", denied: "bad", revoked: "bad", suspended: "bad", expired: "bad" } as const)[status] ?? "neutral";
  return <Badge tone={tone}>{t(`status.${status}`)}</Badge>;
}

export function Card({ title, desc, actions, children, flush }: { title?: ReactNode; desc?: ReactNode; actions?: ReactNode; children: ReactNode; flush?: boolean }) {
  return (
    <section className={flush ? "card flush" : "card"}>
      {(title || actions) && (
        <header className="card-head">
          <div>
            {title && <h3>{title}</h3>}
            {desc && <p>{desc}</p>}
          </div>
          {actions}
        </header>
      )}
      {children}
    </section>
  );
}

export function EmptyState({ title, children, icon }: { title: ReactNode; children?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="empty">
      {icon ?? <Inbox size={28} className="icon" />}
      <b>{title}</b>
      {children}
    </div>
  );
}

export function SkeletonRows({ rows = 3 }: { rows?: number }) {
  return (
    <div style={{ display: "grid", gap: 12, padding: "0.5rem 0" }} aria-hidden>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skeleton" style={{ width: `${90 - i * 15}%` }} />
      ))}
    </div>
  );
}

/* ---------------- Toasts ---------------- */
interface Toast {
  id: number;
  text: string;
  kind: "ok" | "error";
}
const ToastCtx = createContext<(text: string, kind?: "ok" | "error") => void>(() => {});
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((text: string, kind: "ok" | "error" = "ok") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-3), { id, text, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === "error" ? 6000 : 3000);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.kind === "error" ? "error" : ""}`}>
            {t.kind === "error" ? <TriangleAlert size={16} className="icon" /> : <CircleCheck size={16} className="icon" />}
            <span>{t.text}</span>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

/* ---------------- Dialog ---------------- */
export function Dialog({
  open,
  onClose,
  title,
  desc,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  desc?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const t = useT();
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={(e) => (e.preventDefault(), onClose())}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      {open && (
        <>
          <div className="dialog-head">
            <div>
              <h3 id={titleId}>{title}</h3>
              {desc && <p>{desc}</p>}
            </div>
            <Button variant="ghost" size="sm" iconOnly icon={<X size={16} />} onClick={onClose}>
              {t("common.close")}
            </Button>
          </div>
          {children && <div className="dialog-body">{children}</div>}
          {footer && <div className="dialog-foot">{footer}</div>}
        </>
      )}
    </dialog>
  );
}

/* ---------------- Confirm ---------------- */
interface ConfirmOpts {
  title: string;
  body?: string;
  confirm?: string;
  danger?: boolean;
}
const ConfirmCtx = createContext<(o: ConfirmOpts) => Promise<boolean>>(async () => false);
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const t = useT();
  const [state, setState] = useState<(ConfirmOpts & { resolve: (v: boolean) => void }) | null>(null);
  const ask = useCallback((o: ConfirmOpts) => new Promise<boolean>((resolve) => setState({ ...o, resolve })), []);
  const done = (v: boolean) => {
    state?.resolve(v);
    setState(null);
  };
  return (
    <ConfirmCtx.Provider value={ask}>
      {children}
      <Dialog
        open={!!state}
        onClose={() => done(false)}
        title={state?.title}
        desc={state?.body}
        footer={
          <>
            <Button onClick={() => done(false)}>{t("common.cancel")}</Button>
            <Button variant={state?.danger ? "danger-solid" : "primary"} onClick={() => done(true)} autoFocus>
              {state?.confirm ?? t("common.confirm")}
            </Button>
          </>
        }
      />
    </ConfirmCtx.Provider>
  );
}
export const useConfirm = () => useContext(ConfirmCtx);

/* ---------------- Segmented / Tabs ---------------- */
function arrowNav(e: KeyboardEvent<HTMLElement>, count: number, index: number, go: (i: number) => void) {
  const rtl = document.documentElement.dir === "rtl";
  const next = rtl ? "ArrowLeft" : "ArrowRight";
  const prev = rtl ? "ArrowRight" : "ArrowLeft";
  let to = -1;
  if (e.key === next) to = (index + 1) % count;
  else if (e.key === prev) to = (index - 1 + count) % count;
  else if (e.key === "Home") to = 0;
  else if (e.key === "End") to = count - 1;
  if (to < 0) return;
  e.preventDefault();
  go(to);
  const btns = (e.currentTarget.parentElement?.querySelectorAll("[role=tab],[role=radio]") ?? []) as NodeListOf<HTMLElement>;
  btns[to]?.focus();
}

export function Segmented<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode; icon?: ReactNode }[]; label: string }) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map((o, i) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          tabIndex={o.value === value ? 0 : -1}
          onClick={() => onChange(o.value)}
          onKeyDown={(e) => arrowNav(e, options.length, i, (j) => onChange(options[j].value))}
        >
          {o.icon}
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Tabs({ tabs, value, onChange }: { tabs: { id: string; label: ReactNode; content: ReactNode }[]; value?: string; onChange?: (id: string) => void }) {
  const [inner, setInner] = useState(tabs[0]?.id);
  const active = value ?? inner;
  const set = onChange ?? setInner;
  const base = useId();
  return (
    <div>
      <div className="tab-list" role="tablist">
        {tabs.map((tab, i) => (
          <button
            key={tab.id}
            id={`${base}-${tab.id}`}
            role="tab"
            type="button"
            className="tab"
            aria-selected={tab.id === active}
            tabIndex={tab.id === active ? 0 : -1}
            onClick={() => set(tab.id)}
            onKeyDown={(e) => arrowNav(e, tabs.length, i, (j) => set(tabs[j].id))}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div className="tab-panel" role="tabpanel" aria-labelledby={`${base}-${active}`}>
        {tabs.find((x) => x.id === active)?.content}
      </div>
    </div>
  );
}

/* ---------------- Clipboard / Code / Secret ---------------- */
export function useCopy() {
  const toast = useToast();
  const t = useT();
  const [copied, setCopied] = useState(false);
  const copy = useCallback(
    async (text: string) => {
      try {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        toast(t("common.copied"));
        setTimeout(() => setCopied(false), 1500);
      } catch {
        toast(t("common.copyFailed"), "error");
      }
    },
    [toast, t],
  );
  return { copy, copied };
}

export function CodeBlock({ code, lang, title }: { code: string; lang?: string; title?: string }) {
  const { copy, copied } = useCopy();
  const t = useT();
  return (
    <div className="code">
      <div className="code-head">
        <span>{title ?? lang ?? ""}</span>
        <Button size="sm" variant="ghost" icon={copied ? <Check size={14} /> : <Copy size={14} />} onClick={() => void copy(code)}>
          {copied ? t("common.copied") : t("common.copy")}
        </Button>
      </div>
      <pre>
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function SecretReveal({ secret }: { secret: string }) {
  const [shown, setShown] = useState(false);
  const { copy, copied } = useCopy();
  const t = useT();
  return (
    <div className="secret">
      <code>{shown ? secret : `${secret.slice(0, 12)}${"•".repeat(24)}`}</code>
      <Button size="sm" variant="ghost" iconOnly icon={shown ? <EyeOff size={15} /> : <Eye size={15} />} onClick={() => setShown(!shown)}>
        {shown ? t("common.hide") : t("common.show")}
      </Button>
      <Button size="sm" variant="primary" icon={copied ? <Check size={14} /> : <Copy size={14} />} onClick={() => void copy(secret)}>
        {copied ? t("common.copied") : t("common.copy")}
      </Button>
    </div>
  );
}

/* ---------------- Scope chips ---------------- */
export const ALL_SCOPES = Object.keys(SCOPE_INFO) as Scope[];
export function ScopeChips({ value, onChange, held, label }: { value: Scope[]; onChange: (s: Scope[]) => void; held: Scope[]; label: string }) {
  const t = useT();
  return (
    <div className="chips" role="group" aria-label={label}>
      {ALL_SCOPES.map((s) => {
        const allowed = held.includes(s);
        const on = value.includes(s);
        return (
          <button
            key={s}
            type="button"
            className="chip"
            aria-pressed={on}
            disabled={!allowed}
            title={allowed ? t(`scopes.${s}.desc`) : t("scopes.notHeld")}
            onClick={() => onChange(on ? value.filter((x) => x !== s) : [...value, s])}
          >
            {on && <Check size={13} />}
            {s}
          </button>
        );
      })}
    </div>
  );
}

/* ---------------- Popover helper ---------------- */
export function usePopover() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        (ref.current?.querySelector("button") as HTMLElement | null)?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return { open, setOpen, ref };
}

/* ---------------- Rich text for translated prose: `code` and **bold** ---------------- */
export function Rich({ text }: { text: string }) {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith("`") && p.endsWith("`") ? (
          <code key={i}>{p.slice(1, -1)}</code>
        ) : p.startsWith("**") && p.endsWith("**") ? (
          <b key={i}>{p.slice(2, -2)}</b>
        ) : (
          p
        ),
      )}
    </>
  );
}
