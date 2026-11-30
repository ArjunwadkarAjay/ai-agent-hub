import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router";
import { AuthProvider } from "./auth";
import { ThemeProvider } from "./theme";
import { I18nProvider, useT } from "./i18n";
import { ConfirmProvider, ToastProvider, EmptyState } from "./components/ui";
import { DocsLayout, Layout } from "./components/Layout";
import { Home } from "./pages/Home";
import { Login, Signup } from "./pages/Auth";
import { DashAi, DashboardLayout, DashKeys, DashOverview, DashUsage } from "./pages/Dashboard";
import { AdminLayout, AdminProviders, AdminRequests, AdminUsers } from "./pages/Admin";
import { A2ADocs, AccessDocs, ApiDocs, ClientsDocs, DocsOverview, McpDocs, Quickstart, SkillsDocs } from "./pages/Docs";
import "./styles/tokens.css";
import "./styles/components.css";

function NotFound() {
  const t = useT();
  return <div className="page"><EmptyState title={t("common.notFound")} /></div>;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ThemeProvider>
      <I18nProvider>
        <ToastProvider>
          <ConfirmProvider>
            <AuthProvider>
              <BrowserRouter>
                <Routes>
                  <Route element={<Layout />}>
                    <Route index element={<Home />} />
                    <Route path="login" element={<Login />} />
                    <Route path="signup" element={<Signup />} />
                    <Route path="dashboard" element={<DashboardLayout />}>
                      <Route index element={<DashOverview />} />
                      <Route path="keys" element={<DashKeys />} />
                      <Route path="ai" element={<DashAi />} />
                      <Route path="usage" element={<DashUsage />} />
                    </Route>
                    <Route path="admin" element={<AdminLayout />}>
                      <Route index element={<AdminRequests />} />
                      <Route path="users" element={<AdminUsers />} />
                      <Route path="providers" element={<AdminProviders />} />
                    </Route>
                    <Route path="docs" element={<DocsLayout />}>
                      <Route index element={<DocsOverview />} />
                      <Route path="quickstart" element={<Quickstart />} />
                      <Route path="access" element={<AccessDocs />} />
                      <Route path="clients" element={<ClientsDocs />} />
                      <Route path="skills" element={<SkillsDocs />} />
                      <Route path="mcp" element={<McpDocs />} />
                      <Route path="a2a" element={<A2ADocs />} />
                      <Route path="api" element={<ApiDocs />} />
                    </Route>
                    <Route path="*" element={<NotFound />} />
                  </Route>
                </Routes>
              </BrowserRouter>
            </AuthProvider>
          </ConfirmProvider>
        </ToastProvider>
      </I18nProvider>
    </ThemeProvider>
  </StrictMode>,
);
