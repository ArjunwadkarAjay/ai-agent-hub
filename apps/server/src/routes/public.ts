import { Router } from "express";
import { z } from "zod";
import { builtinTools, describeTool, runTool, SCOPES, ToolError, PROVIDERS, ALL_SCOPES, FREE_SCOPES, APPROVAL_SCOPES } from "@hub/core";
import type { HubContext } from "../context.js";
import { requireScope } from "../auth/principal.js";
import { HttpError } from "../store.js";
import { ah, param, parse } from "./util.js";

/** Public catalog + key-protected REST access to skills and tools. */
export function publicRoutes(ctx: HubContext, pkgVersion: string): Router {
  const r = Router();
  const { skills, store, config } = ctx;

  r.get("/health", async (_req, res) => res.json({ ok: true, version: pkgVersion }));

  r.get("/info", async (_req, res) =>
    res.json({
      name: "ai-agent-hub",
      version: pkgVersion,
      publicUrl: config.publicUrl,
      endpoints: { mcp: `${config.publicUrl}/mcp`, a2a: `${config.publicUrl}/a2a`, agentCard: `${config.publicUrl}/.well-known/agent-card.json` },
      scopes: { all: ALL_SCOPES, free: FREE_SCOPES, approval: APPROVAL_SCOPES },
      providers: PROVIDERS,
    }),
  );

  // Catalog (names/descriptions) is public so the website can show it.
  r.get("/skills", async (_req, res) => res.json({ skills: skills.list() }));
  r.get("/tools", async (_req, res) =>
    res.json({
      tools: [
        ...builtinTools.map(describeTool),
        { name: "ask_agent", title: "Ask agent (AI)", description: "Ask the hub's AI agent, optionally applying a skill.", scope: SCOPES.AI_INVOKE },
      ],
    }),
  );

  // Full skill content requires a key with skills:read.
  r.get("/skills/:name", requireScope(SCOPES.SKILLS_READ), async (req, res, next) => {
    const s = skills.get(param(req, "name"));
    if (!s) return next(new HttpError(404, "Skill not found"));
    store.logUsage({ userId: req.principal!.user.id, keyId: req.principal!.key?.id, channel: "rest", action: `skill:${s.name}` });
    res.json({ skill: s });
  });

  r.post(
    "/tools/:name",
    ah(async (req, res) => {
      if (!req.principal) throw new HttpError(401, "API key required", "unauthorized");
      const name = param(req, "name");
      try {
        const result = await runTool(name, req.body, { skills }, req.principal.scopes);
        store.logUsage({ userId: req.principal.user.id, keyId: req.principal.key?.id, channel: "rest", action: name });
        res.json({ result });
      } catch (e) {
        if (e instanceof ToolError) throw new HttpError(e.code === "not_found" ? 404 : e.code === "forbidden" ? 403 : 400, e.message, e.code);
        throw new HttpError(400, (e as Error).message, "tool_error");
      }
    }),
  );

  r.post(
    "/ask",
    requireScope(SCOPES.AI_INVOKE),
    ah(async (req, res) => {
      const body = parse(
        z.object({ prompt: z.string().min(1), skill: z.string().optional(), provider: z.enum(PROVIDERS).optional(), model: z.string().optional() }),
        req.body,
      );
      res.json(await ctx.ai.ask(req.principal!, body, "rest"));
    }),
  );

  return r;
}
