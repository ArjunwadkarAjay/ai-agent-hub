import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import en from "./locales/en.json";

export const LOCALES = [
  { code: "en", name: "English", english: "English" },
  { code: "zh-CN", name: "简体中文", english: "Chinese (Simplified)" },
  { code: "hi", name: "हिन्दी", english: "Hindi" },
  { code: "es", name: "Español", english: "Spanish" },
  { code: "fr", name: "Français", english: "French" },
  { code: "ar", name: "العربية", english: "Arabic", rtl: true },
  { code: "bn", name: "বাংলা", english: "Bengali" },
  { code: "pt-BR", name: "Português (Brasil)", english: "Portuguese" },
  { code: "ru", name: "Русский", english: "Russian" },
  { code: "ja", name: "日本語", english: "Japanese" },
  { code: "de", name: "Deutsch", english: "German" },
] as const;
export type LocaleCode = (typeof LOCALES)[number]["code"];

type Messages = { [k: string]: string | Messages };
const loaders = import.meta.glob<{ default: Messages }>(["./locales/*.json", "!./locales/en.json"]);
const STORAGE_KEY = "hub.locale";

function isLocale(c: string): c is LocaleCode {
  return LOCALES.some((l) => l.code === c);
}

/** Saved choice → browser languages (exact, then base language) → en. */
export function detectLocale(): LocaleCode {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && isLocale(saved)) return saved;
  } catch {
    /* ignore */
  }
  for (const lang of navigator.languages ?? [navigator.language]) {
    if (isLocale(lang)) return lang;
    const base = lang.split("-")[0];
    const match = LOCALES.find((l) => l.code === base || l.code.split("-")[0] === base);
    if (match) return match.code;
  }
  return "en";
}

function lookup(msgs: Messages | undefined, key: string): string | undefined {
  let cur: string | Messages | undefined = msgs;
  for (const part of key.split(".")) {
    if (!cur || typeof cur === "string") return undefined;
    cur = cur[part];
  }
  return typeof cur === "string" ? cur : undefined;
}

export type TFn = (key: string, vars?: Record<string, string | number>) => string;

interface I18nState {
  locale: LocaleCode;
  setLocale: (l: LocaleCode) => void;
  t: TFn;
  fmtDate: (s: string | null | undefined) => string;
  fmtNumber: (n: number) => string;
}
const Ctx = createContext<I18nState>(null!);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<LocaleCode>(detectLocale);
  const [messages, setMessages] = useState<Messages | undefined>(locale === "en" ? (en as Messages) : undefined);

  useEffect(() => {
    let live = true;
    const meta = LOCALES.find((l) => l.code === locale)!;
    document.documentElement.lang = locale;
    document.documentElement.dir = "rtl" in meta && meta.rtl ? "rtl" : "ltr";
    try {
      localStorage.setItem(STORAGE_KEY, locale);
    } catch {
      /* ignore */
    }
    if (locale === "en") {
      setMessages(en as Messages);
      return;
    }
    const load = loaders[`./locales/${locale}.json`];
    load?.()
      .then((m) => live && setMessages(m.default))
      .catch(() => live && setMessages(undefined));
    return () => {
      live = false;
    };
  }, [locale]);

  const plural = useMemo(() => new Intl.PluralRules(locale), [locale]);

  const t = useCallback<TFn>(
    (key, vars) => {
      // Plurals: "key" may have ".one"/".other"/... children selected by vars.count.
      let msg: string | undefined;
      if (vars && typeof vars.count === "number") {
        const cat = plural.select(vars.count);
        msg = lookup(messages, `${key}.${cat}`) ?? lookup(messages, `${key}.other`) ?? lookup(en as Messages, `${key}.${cat}`) ?? lookup(en as Messages, `${key}.other`);
      }
      msg ??= lookup(messages, key) ?? lookup(en as Messages, key) ?? key;
      return vars ? msg.replace(/\{(\w+)\}/g, (_, v) => (v in vars ? String(vars[v]) : `{${v}}`)) : msg;
    },
    [messages, plural],
  );

  const dateFmt = useMemo(() => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }), [locale]);
  const numFmt = useMemo(() => new Intl.NumberFormat(locale), [locale]);

  const value: I18nState = {
    locale,
    setLocale: setLocaleState,
    t,
    fmtDate: (s) => (s ? dateFmt.format(new Date(s)) : "—"),
    fmtNumber: (n) => numFmt.format(n),
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useI18n = () => useContext(Ctx);
export const useT = () => useContext(Ctx).t;
