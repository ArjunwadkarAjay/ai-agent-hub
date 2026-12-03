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

  r.get("/overview", async (_req, res) => {
    res.json({
      users: (await store.listUsers()).length,
      pendingRequests: (await store.listRequests({ status: "pending" })).length,
      hubProviders: (await store.listProviderKeys(HUB_OWNER)),
      usage: (await store.usageSummary()).totals,
    });
  });

  // ----- users -----
  r.get("/users", async (_req, res) => {
    const keys = (await store.listApiKeys());
    const users = await store.listUsers();
    res.json({
      users: await Promise.all(
        users.map(async (u) => ({
          ...u,
          keys: keys.filter((k) => k.userId === u.id),
          byok: (await store.listProviderKeys(u.id)).map((p) => p.provider),
        })),
      ),
    });
  });

  r.patch(
    "/users/:id",
    ah(async (req, res) => {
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
      const u = (await store.getUser(id));
      if (!u) throw new HttpError(404, "User not found");
      const { addCredits, ...patch } = body;
      if (addCredits !== undefined) patch.aiCredits = Math.max(0, (patch.aiCredits ?? u.aiCredits) + addCredits);
      res.json({ user: (await store.updateUser(id, patch as any)) });
    }),
  );

  // ----- api keys (override scopes / revoke any key) -----
  r.patch(
    "/keys/:id",
    ah(async (req, res) => {
      const body = parse(z.object({ scopes: ScopeList }), req.body);
      res.json({ key: (await store.updateApiKeyScopes(param(req, "id"), body.scopes as any)) });
    }),
  );
  r.delete(
    "/keys/:id",
    ah(async (req, res) => {
      (await store.revokeApiKey(param(req, "id")));
      res.json({ ok: true });
    }),
  );

  // ----- access requests -----
  r.get("/requests", async (req, res) => {
    const status = typeof req.query.status === "string" ? req.query.status : undefined;
    res.json({ requests: (await store.listRequests({ status })) });
  });

  r.post(
    "/requests/:id/decision",
    ah(async (req, res) => {
      const body = parse(
        z.object({ approve: z.boolean(), credits: z.number().int().min(0).max(1000000).optional(), note: z.string().max(2000).optional() }),
        req.body,
      );
      res.json({ request: (await store.decideRequest(param(req, "id"), req.principal!.user.id, body)) });
    }),
  );

  // ----- hub-funded provider keys (back AI credits) -----
  r.get("/providers", async (_req, res) => res.json({ providerKeys: (await store.listProviderKeys(HUB_OWNER)) }));
  r.put(
    "/providers/:provider",
    ah(async (req, res) => {
      const provider = parse(z.enum(PROVIDERS), param(req, "provider"));
      const body = parse(z.object({ apiKey: z.string().min(8), baseUrl: z.url().optional(), model: z.string().optional() }), req.body);
      res.json({ providerKey: (await store.setProviderKey(HUB_OWNER, { provider, ...body })) });
    }),
  );
  r.delete(
    "/providers/:provider",
    ah(async (req, res) => {
      (await store.deleteProviderKey(HUB_OWNER, parse(z.enum(PROVIDERS), param(req, "provider"))));
      res.json({ ok: true });
    }),
  );

  r.get("/usage", async (_req, res) => res.json((await store.usageSummary())));

  return r;
}
