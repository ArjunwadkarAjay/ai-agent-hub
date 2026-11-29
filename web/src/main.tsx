import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router";
import { AuthProvider } from "./auth";
import { DocsLayout, Layout } from "./components/Layout";
import { Home } from "./pages/Home";
import { Login, Signup } from "./pages/Auth";
import { Dashboard } from "./pages/Dashboard";
import { Admin } from "./pages/Admin";
import { A2ADocs, AccessDocs, ApiDocs, ClientsDocs, DocsOverview, McpDocs, Quickstart, SkillsDocs } from "./pages/Docs";
import "./styles.css";

function NotFound() {
  return <div className="page"><h1>Not found</h1></div>;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="login" element={<Login />} />
            <Route path="signup" element={<Signup />} />
            <Route path="dashboard" element={<Dashboard />} />
            <Route path="admin" element={<Admin />} />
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
  </StrictMode>,
);
