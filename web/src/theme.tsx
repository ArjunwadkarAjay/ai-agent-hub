import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

export type Mode = "system" | "light" | "dark";
export const ACCENTS = ["teal", "blue", "green", "amber", "rose", "graphite", "violet"] as const;
export type Accent = (typeof ACCENTS)[number];

/** Swatch colors shown in the picker (the real palette lives in styles/tokens.css). */
export const ACCENT_SWATCH: Record<Accent, string> = {
  teal: "#0f766e",
  blue: "#2563eb",
  green: "#15803d",
  amber: "#b45309",
  rose: "#be123c",
  graphite: "#3f3f46",
  violet: "#6d28d9",
};

const STORAGE_KEY = "hub.theme";
const envDefault = import.meta.env.VITE_DEFAULT_ACCENT as string | undefined;
export const DEFAULT_ACCENT: Accent = ACCENTS.includes(envDefault as Accent) ? (envDefault as Accent) : "teal";

interface Stored {
  mode: Mode;
  accent: Accent;
}

function read(): Stored {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    return {
      mode: ["system", "light", "dark"].includes(raw.mode) ? raw.mode : "system",
      accent: ACCENTS.includes(raw.accent) ? raw.accent : DEFAULT_ACCENT,
    };
  } catch {
    return { mode: "system", accent: DEFAULT_ACCENT };
  }
}

function apply({ mode, accent }: Stored) {
  const el = document.documentElement;
  if (mode === "system") el.removeAttribute("data-theme");
  else el.setAttribute("data-theme", mode);
  el.setAttribute("data-accent", accent);
}

interface ThemeState extends Stored {
  setMode: (m: Mode) => void;
  setAccent: (a: Accent) => void;
}
const Ctx = createContext<ThemeState>(null!);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Stored>(read);
  useEffect(() => {
    apply(state);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* storage unavailable */
    }
  }, [state]);
  const setMode = useCallback((mode: Mode) => setState((s) => ({ ...s, mode })), []);
  const setAccent = useCallback((accent: Accent) => setState((s) => ({ ...s, accent })), []);
  return <Ctx.Provider value={{ ...state, setMode, setAccent }}>{children}</Ctx.Provider>;
}

export const useTheme = () => useContext(Ctx);
