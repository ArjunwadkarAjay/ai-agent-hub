import { Fragment, useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router";
import { BookOpen, KeyRound, LayoutDashboard, LogOut, Menu, Plug, Shield, Sparkles, X, ChevronLeft, ChevronRight } from "lucide-react";
import { useAuth } from "../auth";
import { useT } from "../i18n";
import { Button } from "./ui";
import { AccentSwatches, LanguageList, LanguagePicker, ModeSegmented, ThemePicker } from "./Pickers";

export function BrandMark() {
  return (
    <span className="brand-mark" aria-hidden>
      <svg width="16" height="16" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
        <circle cx="16" cy="16" r="3.5" fill="currentColor" stroke="none" />
        <circle cx="7" cy="8.5" r="2.4" />
        <circle cx="25" cy="8.5" r="2.4" />
        <circle cx="16" cy="26.5" r="2.4" />
        <path d="M9 10.5l4.3 3.3M23 10.5l-4.3 3.3M16 19.5v4.5" />
      </svg>
    </span>
  );
}

export function Layout() {
  const { user, logout } = useAuth();
  const t = useT();
  const [menu, setMenu] = useState(false);
  const loc = useLocation();
  useEffect(() => setMenu(false), [loc.pathname]);
  // "Docs" is active on docs pages other than the ones with their own top-level link.
  const docsActive = loc.pathname.startsWith("/docs") && !/^\/docs\/(clients|skills)/.test(loc.pathname);
  useEffect(() => {
    document.body.style.overflow = menu ? "hidden" : "";
  }, [menu]);

  const links = (
    <>
      <NavLink to="/docs" className={() => (docsActive ? "active" : "")}>{t("nav.docs")}</NavLink>
      <NavLink to="/docs/clients">{t("nav.connect")}</NavLink>
      <NavLink to="/docs/skills">{t("nav.skills")}</NavLink>
      {user && <NavLink to="/dashboard">{t("nav.dashboard")}</NavLink>}
      {user?.role === "admin" && <NavLink to="/admin">{t("nav.admin")}</NavLink>}
    </>
  );

  return (
    <div className="app">
      <a href="#main" className="sr-only">{t("nav.skip")}</a>
      <header className="topbar">
        <div className="topbar-inner">
          <Link to="/" className="brand">
            <BrandMark />
            <span>ai-agent-hub</span>
          </Link>
          <nav className="topnav" aria-label={t("nav.main")}>{links}</nav>
          <div className="topbar-end">
            <span className="desktop-only"><LanguagePicker /></span>
            <span className="desktop-only"><ThemePicker /></span>
            {user ? (
              <Button className="desktop-only" variant="ghost" size="sm" icon={<LogOut size={15} />} onClick={() => void logout()}>
                {t("nav.logout")}
              </Button>
            ) : (
              <>
                <Link to="/login" className="btn ghost sm desktop-only">{t("nav.login")}</Link>
                <Link to="/signup" className="btn primary sm desktop-only">{t("nav.getKey")}</Link>
              </>
            )}
            <Button className="menu-btn" variant="ghost" iconOnly icon={menu ? <X size={18} /> : <Menu size={18} />} aria-expanded={menu} onClick={() => setMenu(!menu)}>
              {t("nav.menu")}
            </Button>
          </div>
        </div>
      </header>
      {menu && (
        <div className="drawer">
          <NavLink to="/docs"><BookOpen size={17} />{t("nav.docs")}</NavLink>
          <NavLink to="/docs/clients"><Plug size={17} />{t("nav.connect")}</NavLink>
          <NavLink to="/docs/skills"><Sparkles size={17} />{t("nav.skills")}</NavLink>
          {user && <NavLink to="/dashboard"><LayoutDashboard size={17} />{t("nav.dashboard")}</NavLink>}
          {user?.role === "admin" && <NavLink to="/admin"><Shield size={17} />{t("nav.admin")}</NavLink>}
          <hr />
          {user ? (
            <button className="drawer-item" onClick={() => void logout()}><LogOut size={17} />{t("nav.logout")}</button>
          ) : (
            <>
              <NavLink to="/login">{t("nav.login")}</NavLink>
              <NavLink to="/signup"><KeyRound size={17} />{t("nav.getKey")}</NavLink>
            </>
          )}
          <hr />
          <div className="field"><span className="field-label">{t("theme.mode")}</span><ModeSegmented /></div>
          <div className="field" style={{ marginTop: 12 }}><span className="field-label">{t("theme.accent")}</span><AccentSwatches /></div>
          <div className="field" style={{ marginTop: 12 }}><span className="field-label">{t("language.title")}</span><LanguageList /></div>
        </div>
      )}
      <main id="main">
        <Outlet />
      </main>
      <footer className="footer">
        <div className="footer-inner">
          <span>{t("footer.tagline")}</span>
          <span>
            <a href="/api/info">{t("footer.apiInfo")}</a> · <a href="/.well-known/agent-card.json">{t("footer.agentCard")}</a>
          </span>
        </div>
      </footer>
    </div>
  );
}

export const DOC_PAGES = [
  { group: "start", slug: "", key: "overview" },
  { group: "start", slug: "quickstart", key: "quickstart" },
  { group: "start", slug: "access", key: "access" },
  { group: "connect", slug: "clients", key: "clients" },
  { group: "reference", slug: "skills", key: "skills" },
  { group: "reference", slug: "mcp", key: "mcp" },
  { group: "reference", slug: "a2a", key: "a2a" },
  { group: "reference", slug: "api", key: "api" },
] as const;

export function DocsLayout() {
  const t = useT();
  const loc = useLocation();
  const current = loc.pathname.replace(/^\/docs\/?/, "").replace(/\/$/, "");
  const idx = DOC_PAGES.findIndex((p) => p.slug === current);
  const prev = idx > 0 ? DOC_PAGES[idx - 1] : null;
  const next = idx >= 0 && idx < DOC_PAGES.length - 1 ? DOC_PAGES[idx + 1] : null;
  let lastGroup = "";
  return (
    <div className="page with-sidenav">
      <nav className="sidenav" aria-label={t("nav.docs")}>
        {DOC_PAGES.map((p) => {
          const head = p.group !== lastGroup ? <div className="sidenav-group">{t(`docs.groups.${p.group}`)}</div> : null;
          lastGroup = p.group;
          return (
            <Fragment key={p.slug}>
              {head}
              <NavLink to={`/docs${p.slug ? "/" + p.slug : ""}`} end>
                {t(`docs.nav.${p.key}`)}
              </NavLink>
            </Fragment>
          );
        })}
      </nav>
      <article className="docs-body">
        <Outlet />
        {idx >= 0 && (
          <nav className="pager" aria-label={t("docs.pager")}>
            {prev && (
              <Link to={`/docs${prev.slug ? "/" + prev.slug : ""}`}>
                <small><ChevronLeft size={12} className="flip" /> {t("docs.previous")}</small>
                {t(`docs.nav.${prev.key}`)}
              </Link>
            )}
            {next && (
              <Link className="next" to={`/docs/${next.slug}`}>
                <small>{t("docs.next")} <ChevronRight size={12} className="flip" /></small>
                {t(`docs.nav.${next.key}`)}
              </Link>
            )}
          </nav>
        )}
      </article>
    </div>
  );
}
