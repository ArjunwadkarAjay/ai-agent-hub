import { Router } from "express";
import { z } from "zod";
import { ALL_SCOPES, PROVIDERS } from "@hub/core";
import type { HubContext } from "../context.js";
import { requireAdmin } from "../auth/principal.js";
import { HUB_OWNER } from "../ai.js";
import { HttpError } from "../store.js";
import { ah, param, parse } from "./util.js";

const ScopeList = z.array(z.enum(ALL_SCOPES as [string, ...string[]]));

export function adminRoutes(ctx: HubContext): Router {
  const r = Router();
  const { store } = ctx;
  r.use(requireAdmin);

  r.get("/overview", (_req, res) => {
    res.json({
      users: store.listUsers().length,
      pendingRequests: store.listRequests({ status: "pending" }).length,
      hubProviders: store.listProviderKeys(HUB_OWNER),
      usage: store.usageSummary().totals,
    });
  });

  // ----- users -----
  r.get("/users", (_req, res) => {
    const keys = store.listApiKeys();
    res.json({
      users: store.listUsers().map((u) => ({
        ...u,
        keys: keys.filter((k) => k.userId === u.id),
        byok: store.listProviderKeys(u.id).map((p) => p.provider),
      })),
    });
  });

  r.patch(
    "/users/:id",
    ah((req, res) => {
      const body = parse(
        z.object({
          role: z.enum(["user", "admin"]).optional(),
          status: z.enum(["active", "suspended"]).optional(),
          scopes: ScopeList.optional(),
          aiCredits: z.number().int().min(0).optional(),
          addCredits: z.number().int().optional(),
        }),
        req.body,
      );
      const id = param(req, "id");
      if (id === req.principal!.user.id && (body.role === "user" || body.status === "suspended")) {
        throw new HttpError(400, "You cannot demote or suspend yourself");
      }
      const u = store.getUser(id);
      if (!u) throw new HttpError(404, "User not found");
      const { addCredits, ...patch } = body;
      if (addCredits !== undefined) patch.aiCredits = Math.max(0, (patch.aiCredits ?? u.aiCredits) + addCredits);
      res.json({ user: store.updateUser(id, patch as any) });
    }),
  );

  // ----- api keys (override scopes / revoke any key) -----
  r.patch(
    "/keys/:id",
    ah((req, res) => {
      const body = parse(z.object({ scopes: ScopeList }), req.body);
      res.json({ key: store.updateApiKeyScopes(param(req, "id"), body.scopes as any) });
    }),
  );
  r.delete(
    "/keys/:id",
    ah((req, res) => {
      store.revokeApiKey(param(req, "id"));
      res.json({ ok: true });
    }),
  );

  // ----- access requests -----
  r.get("/requests", (req, res) => {
    const status = typeof req.query.status === "string" ? req.query.status : undefined;
    res.json({ requests: store.listRequests({ status }) });
  });

  r.post(
    "/requests/:id/decision",
    ah((req, res) => {
      const body = parse(
        z.object({ approve: z.boolean(), credits: z.number().int().min(0).max(1000000).optional(), note: z.string().max(2000).optional() }),
        req.body,
      );
      res.json({ request: store.decideRequest(param(req, "id"), req.principal!.user.id, body) });
    }),
  );

  // ----- hub-funded provider keys (back AI credits) -----
  r.get("/providers", (_req, res) => res.json({ providerKeys: store.listProviderKeys(HUB_OWNER) }));
  r.put(
    "/providers/:provider",
    ah((req, res) => {
      const provider = parse(z.enum(PROVIDERS), param(req, "provider"));
      const body = parse(z.object({ apiKey: z.string().min(8), baseUrl: z.url().optional(), model: z.string().optional() }), req.body);
      res.json({ providerKey: store.setProviderKey(HUB_OWNER, { provider, ...body }) });
    }),
  );
  r.delete(
    "/providers/:provider",
    ah((req, res) => {
      store.deleteProviderKey(HUB_OWNER, parse(z.enum(PROVIDERS), param(req, "provider")));
      res.json({ ok: true });
    }),
  );

  r.get("/usage", (_req, res) => res.json(store.usageSummary()));

  return r;
}
