import { useMemo, useState } from "react";
import { Check, Languages, Monitor, Moon, Palette, Search, Sun } from "lucide-react";
import { ACCENTS, ACCENT_SWATCH, useTheme, type Mode } from "../theme";
import { LOCALES, useI18n } from "../i18n";
import { Button, Segmented, usePopover } from "./ui";

export function ModeSegmented() {
  const { mode, setMode } = useTheme();
  const { t } = useI18n();
  return (
    <Segmented<Mode>
      label={t("theme.mode")}
      value={mode}
      onChange={setMode}
      options={[
        { value: "system", label: t("theme.system"), icon: <Monitor size={14} /> },
        { value: "light", label: t("theme.light"), icon: <Sun size={14} /> },
        { value: "dark", label: t("theme.dark"), icon: <Moon size={14} /> },
      ]}
    />
  );
}

export function AccentSwatches() {
  const { accent, setAccent } = useTheme();
  const { t } = useI18n();
  return (
    <div className="swatches" role="radiogroup" aria-label={t("theme.accent")}>
      {ACCENTS.map((a) => (
        <button
          key={a}
          type="button"
          role="radio"
          aria-checked={a === accent}
          className="swatch"
          style={{ background: ACCENT_SWATCH[a] }}
          title={t(`theme.accents.${a}`)}
          onClick={() => setAccent(a)}
        >
          {a === accent && <Check size={14} />}
          <span className="sr-only">{t(`theme.accents.${a}`)}</span>
        </button>
      ))}
    </div>
  );
}

export function ThemePicker() {
  const { open, setOpen, ref } = usePopover();
  const { t } = useI18n();
  const { accent } = useTheme();
  return (
    <div className="popover-anchor" ref={ref}>
      <Button variant="ghost" iconOnly icon={<Palette size={17} />} aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen(!open)}>
        {t("theme.title")}
      </Button>
      {open && (
        <div className="popover" role="dialog" aria-label={t("theme.title")}>
          <section>
            <h4>{t("theme.mode")}</h4>
            <ModeSegmented />
          </section>
          <section>
            <h4>
              {t("theme.accent")} · <span style={{ textTransform: "none" }}>{t(`theme.accents.${accent}`)}</span>
            </h4>
            <AccentSwatches />
          </section>
        </div>
      )}
    </div>
  );
}

export function LanguageList({ onPick }: { onPick?: () => void }) {
  const { locale, setLocale, t } = useI18n();
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return LOCALES.filter((l) => !s || l.name.toLowerCase().includes(s) || l.english.toLowerCase().includes(s) || l.code.toLowerCase().includes(s));
  }, [q]);
  return (
    <>
      <div className="input-wrap">
        <Search size={15} />
        <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("language.search")} aria-label={t("language.search")} />
      </div>
      <div className="menu-list" role="listbox" aria-label={t("language.title")}>
        {list.map((l) => (
          <button
            key={l.code}
            type="button"
            role="option"
            aria-selected={l.code === locale}
            aria-current={l.code === locale}
            className="menu-item"
            lang={l.code}
            onClick={() => (setLocale(l.code), onPick?.())}
          >
            <span>{l.name}</span>
            {l.code === locale ? <Check size={15} /> : <small lang="en">{l.english}</small>}
          </button>
        ))}
      </div>
    </>
  );
}

export function LanguagePicker() {
  const { open, setOpen, ref } = usePopover();
  const { t, locale } = useI18n();
  return (
    <div className="popover-anchor" ref={ref}>
      <Button variant="ghost" size={undefined} icon={<Languages size={17} />} aria-expanded={open} aria-haspopup="listbox" aria-label={t("language.title")} onClick={() => setOpen(!open)}>
        <span style={{ fontSize: "0.82rem", textTransform: "uppercase" }}>{locale.split("-")[0]}</span>
      </Button>
      {open && (
        <div className="popover" role="dialog" aria-label={t("language.title")}>
          <h4>{t("language.title")}</h4>
          <LanguageList onPick={() => setOpen(false)} />
        </div>
      )}
    </div>
  );
}
