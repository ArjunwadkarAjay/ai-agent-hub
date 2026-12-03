import { Router } from "express";
import { z } from "zod";
import { ALL_SCOPES, APPROVAL_SCOPES, PROVIDERS, type ProviderName } from "@hub/core";
import type { HubContext } from "../context.js";
import { requireSession } from "../auth/principal.js";
import { HttpError } from "../store.js";
import { ah, param, parse } from "./util.js";

/** Self-service routes for a logged-in user: API keys, BYOK model keys, access requests, usage. */
export function accountRoutes(ctx: HubContext): Router {
  const r = Router();
  const { store } = ctx;
  r.use(requireSession);

  // ----- API keys -----
  r.get("/keys", async (req, res) => res.json({ keys: (await store.listApiKeys(req.principal!.user.id)) }));

  r.post(
    "/keys",
    ah(async (req, res) => {
      const body = parse(
        z.object({
          name: z.string().min(1).max(60),
          scopes: z.array(z.enum(ALL_SCOPES as [string, ...string[]])).optional(),
          expiresInDays: z.number().int().min(1).max(3650).optional(),
        }),
        req.body,
      );
      const expiresAt = body.expiresInDays ? new Date(Date.now() + body.expiresInDays * 86400000).toISOString() : null;
      const { key, secret } = (await store.createApiKey(req.principal!.user.id, { name: body.name, scopes: body.scopes as any, expiresAt }));
      res.status(201).json({ key, secret, note: "Store this secret now — it will not be shown again." });
    }),
  );

  r.patch(
    "/keys/:id",
    ah(async (req, res) => {
      const body = parse(z.object({ scopes: z.array(z.enum(ALL_SCOPES as [string, ...string[]])) }), req.body);
      const key = (await store.getApiKey(param(req, "id")));
      const user = req.principal!.user;
      if (!key || key.userId !== user.id) throw new HttpError(404, "Key not found");
      const notHeld = body.scopes.filter((s) => !user.scopes.includes(s as any));
      if (notHeld.length) throw new HttpError(403, `You do not hold scope(s): ${notHeld.join(", ")}`);
      res.json({ key: (await store.updateApiKeyScopes(key.id, body.scopes as any)) });
    }),
  );

  r.delete(
    "/keys/:id",
    ah(async (req, res) => {
      const key = (await store.getApiKey(param(req, "id")));
      if (!key || key.userId !== req.principal!.user.id) throw new HttpError(404, "Key not found");
      (await store.revokeApiKey(key.id));
      res.json({ ok: true });
    }),
  );

  // ----- Bring-your-own model provider keys -----
  r.get("/provider-keys", async (req, res) => res.json({ providerKeys: (await store.listProviderKeys(req.principal!.user.id)) }));

  r.put(
    "/provider-keys/:provider",
    ah(async (req, res) => {
      const provider = parse(z.enum(PROVIDERS), param(req, "provider"));
      const body = parse(z.object({ apiKey: z.string().min(8), baseUrl: z.url().optional(), model: z.string().optional() }), req.body);
      res.json({ providerKey: (await store.setProviderKey(req.principal!.user.id, { provider, ...body })) });
    }),
  );

  r.delete(
    "/provider-keys/:provider",
    ah(async (req, res) => {
      (await store.deleteProviderKey(req.principal!.user.id, param(req, "provider") as ProviderName));
      res.json({ ok: true });
    }),
  );

  // ----- Access requests (AI scope / hub credits) -----
  r.get("/access-requests", async (req, res) => res.json({ requests: (await store.listRequests({ userId: req.principal!.user.id })) }));

  r.post(
    "/access-requests",
    ah(async (req, res) => {
      const body = parse(
        z.discriminatedUnion("kind", [
          z.object({ kind: z.literal("scope"), scope: z.enum(APPROVAL_SCOPES as [string, ...string[]]), reason: z.string().max(2000).optional() }),
          z.object({ kind: z.literal("credits"), credits: z.number().int().min(1).max(100000), reason: z.string().max(2000).optional() }),
        ]),
        req.body,
      );
      const user = req.principal!.user;
      if (body.kind === "scope" && user.scopes.includes(body.scope as any)) throw new HttpError(409, "You already have this scope");
      res.status(201).json({ request: (await store.createRequest(user.id, body as any)) });
    }),
  );

  // ----- Usage -----
  r.get("/usage", async (req, res) => res.json((await store.usageSummary(req.principal!.user.id))));

  return r;
}
