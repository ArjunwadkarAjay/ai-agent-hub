import { Link } from "react-router";
import { ArrowRight, BookOpen, Network, Wrench } from "lucide-react";
import { CodeBlock, Rich } from "../components/ui";
import { useHubInfo } from "../hooks";
import { useT } from "../i18n";

export function Home() {
  const info = useHubInfo();
  const t = useT();
  const features = [
    { icon: <BookOpen size={18} />, key: "skills", to: "/docs/skills" },
    { icon: <Wrench size={18} />, key: "mcp", to: "/docs/mcp" },
    { icon: <Network size={18} />, key: "a2a", to: "/docs/a2a" },
  ];
  return (
    <div className="container">
      <section className="hero">
        <h1>{t("home.title")}</h1>
        <p className="lead">{t("home.lead")}</p>
        <div className="hero-actions">
          <Link to="/signup" className="btn primary lg">{t("home.ctaPrimary")}</Link>
          <Link to="/docs/clients" className="btn lg">{t("home.ctaSecondary")} <ArrowRight size={16} className="flip" /></Link>
        </div>
        <CodeBlock lang="bash" title={t("home.codeTitle")} code={`claude mcp add --transport http ai-agent-hub ${info.endpoints.mcp} \\\n  --header "Authorization: Bearer $HUB_API_KEY"`} />
      </section>

      <section className="features" aria-label={t("home.featuresLabel")}>
        {features.map((f) => (
          <div className="feature" key={f.key}>
            <span className="icon-box">{f.icon}</span>
            <h3>{t(`home.features.${f.key}.title`)}</h3>
            <p><Rich text={t(`home.features.${f.key}.body`)} /></p>
            <Link to={f.to}>{t(`home.features.${f.key}.link`)} <ArrowRight size={14} className="flip" /></Link>
          </div>
        ))}
      </section>

      <section className="section" style={{ paddingBottom: "4rem" }}>
        <h2 style={{ marginTop: 0 }}>{t("home.flowTitle")}</h2>
        <ol className="stepper">
          {["signup", "keys", "request", "approve"].map((k) => (
            <li key={k}>
              <b>{t(`home.flow.${k}.title`)}</b>
              <span>{t(`home.flow.${k}.body`)}</span>
            </li>
          ))}
        </ol>
        <Link to="/docs/access">{t("home.flowLink")} →</Link>
      </section>
    </div>
  );
}
