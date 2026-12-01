import fs from "node:fs";
import path from "node:path";
import express, { type NextFunction, type Request, type Response } from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { SkillRegistry, SCOPES } from "@hub/core";
import { loadConfig, type HubConfig } from "./config.js";
import { openDb } from "./db/index.js";
import { HubStore, HttpError } from "./store.js";
import { identify, rateLimit, requireScope, Sessions } from "./auth/principal.js";
import { AiService } from "./ai.js";
import type { HubContext } from "./context.js";
import { authRoutes } from "./routes/auth.js";
import { accountRoutes } from "./routes/account.js";
import { adminRoutes } from "./routes/admin.js";
import { publicRoutes } from "./routes/public.js";
import { mcpHandler } from "./mcp.js";
import { a2aHandlers, AGENT_CARD_PATH } from "./a2a.js";

export const VERSION = "0.1.0";

export async function createContext(overrides: Partial<HubConfig> = {}): Promise<HubContext> {
  const config = loadConfig(overrides);
  const db = await openDb({ databaseUrl: config.databaseUrl, sqlitePath: config.dbPath });
  const store = new HubStore(db, config.secret);
  const skills = new SkillRegistry(config.skillsDir);
  const ctx: HubContext = { config, store, skills, sessions: new Sessions(config.secret), ai: new AiService(store, skills) };
  await seedAdmin(ctx);
  return ctx;
}

async function seedAdmin({ config, store }: HubContext) {
  if (!config.adminEmail || !config.adminPassword) return;
  const existing = (await store.listUsers()).find((u) => u.email === config.adminEmail!.toLowerCase());
  if (existing) {
    if (existing.role !== "admin") await store.updateUser(existing.id, { role: "admin", scopes: Object.values(SCOPES) });
    return;
  }
  try {
    await store.createUser({ email: config.adminEmail, password: config.adminPassword, name: "Admin", role: "admin" });
  } catch (e) {
    // Another cold-starting instance may have seeded it first.
    if ((e as { status?: number }).status !== 409) throw e;
    return;
  }
  console.log(`[hub] Seeded admin ${config.adminEmail}`);
}

export function createApp(ctx: HubContext) {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", true);
  // "*" allows any origin for API-key (header) auth, but never with cookies.
  // Cookie (dashboard) auth cross-origin works only for explicitly listed origins.
  app.use(
    cors(
      ctx.config.corsOrigins === "*"
        ? { origin: "*", credentials: false, exposedHeaders: ["Mcp-Session-Id"] }
        : { origin: ctx.config.corsOrigins, credentials: true, exposedHeaders: ["Mcp-Session-Id"] },
    ),
  );
  app.use(express.json({ limit: "2mb" }));
  app.use(cookieParser());
  app.use(identify(ctx.store, ctx.sessions));

  // CSRF defence for cookie-authenticated mutations: any request body must be JSON
  // (cross-site HTML forms can't send application/json without a CORS preflight).
  app.use("/api", (req, _res, next) => {
    const hasBody = Number(req.headers["content-length"] ?? 0) > 0 || req.headers["transfer-encoding"] !== undefined;
    if (["POST", "PUT", "PATCH", "DELETE"].includes(req.method) && req.principal?.via === "session" && hasBody && !req.is("application/json")) {
      return next(new HttpError(415, "Content-Type must be application/json"));
    }
    next();
  });

  const limiter = rateLimit(ctx.config.rateLimitPerMinute);

  // ----- REST API -----
  app.use("/api/auth", authRoutes(ctx));
  app.use("/api/account", accountRoutes(ctx));
  app.use("/api/admin", adminRoutes(ctx));
  app.use("/api", limiter, publicRoutes(ctx, VERSION));

  // ----- MCP (Streamable HTTP) -----
  app.all("/mcp", requireScope(SCOPES.TOOLS_BASIC), limiter, mcpHandler(ctx, VERSION));

  // ----- A2A -----
  const a2a = a2aHandlers(ctx, VERSION);
  app.use(`/${AGENT_CARD_PATH}`, a2a.card);
  app.use("/a2a", requireScope(SCOPES.A2A_BASIC), limiter, a2a.jsonRpc);

  // ----- Web app (static) -----
  if (fs.existsSync(ctx.config.webDist)) {
    app.use(express.static(ctx.config.webDist, { index: false, maxAge: "1h" }));
    app.get(/^\/(?!api|mcp|a2a|\.well-known).*/, (_req, res) => res.sendFile(path.join(ctx.config.webDist, "index.html")));
  } else {
    app.get("/", (_req, res) =>
      res.type("text").send(`ai-agent-hub ${VERSION} is running.\nWeb app not built: run "npm run build -w @hub/web".\nAPI: /api/info  MCP: /mcp  A2A: /a2a`),
    );
  }

  // ----- errors -----
  app.use((req: Request, _res: Response, next: NextFunction) => next(new HttpError(404, `Not found: ${req.method} ${req.path}`, "not_found")));
  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    const status = err instanceof HttpError ? err.status : (err as { status?: number }).status ?? 500;
    const code = err instanceof HttpError ? err.code : "error";
    if (status >= 500) console.error(err);
    const message = status >= 500 && !(err instanceof HttpError) ? "Internal server error" : (err as Error).message;
    if (req.path.startsWith("/mcp") || req.path.startsWith("/a2a")) {
      res.status(status).json({ jsonrpc: "2.0", error: { code: status === 401 ? -32001 : status === 403 ? -32003 : -32000, message }, id: null });
      return;
    }
    res.status(status).json({ error: { code, message } });
  });

  return app;
}
