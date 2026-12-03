import { Router, type Response } from "express";
import { z } from "zod";
import { APPROVAL_SCOPES, PROVIDERS } from "@hub/core";
import type { HubContext } from "../context.js";
import { requireSession, SESSION_COOKIE } from "../auth/principal.js";
import { HttpError } from "../store.js";
import { ah, parse } from "./util.js";

const Signup = z.object({
  email: z.email(),
  password: z.string().min(8, "Password must be at least 8 characters"),
  name: z.string().max(100).optional(),
  /** Optional: request admin approval for AI features at signup. */
  requestAi: z.boolean().optional(),
  /** Optional: request hub-funded AI credits (for users without their own model key). */
  requestCredits: z.number().int().min(1).max(100000).optional(),
  reason: z.string().max(2000).optional(),
  /** Optional: bring-your-own model key at signup. */
  providerKey: z
    .object({ provider: z.enum(PROVIDERS), apiKey: z.string().min(8), baseUrl: z.url().optional(), model: z.string().optional() })
    .optional(),
});

export function authRoutes(ctx: HubContext): Router {
  const r = Router();
  const { store, sessions, config } = ctx;

  const setCookie = async (res: Response, userId: string) => {
    res.cookie(SESSION_COOKIE, await sessions.issue(userId), {
      httpOnly: true,
      sameSite: "lax",
      secure: config.cookieSecure,
      maxAge: 7 * 24 * 3600 * 1000,
      path: "/",
    });
  };

  r.post(
    "/signup",
    ah(async (req, res) => {
      const body = parse(Signup, req.body);
      const makeAdmin = config.firstUserIsAdmin && (await store.countAdmins()) === 0;
      const user = (await store.createUser({ email: body.email, password: body.password, name: body.name, role: makeAdmin ? "admin" : "user" }));
      // Free-tier key is issued immediately so the user can connect tools right away.
      const { key, secret } = (await store.createApiKey(user.id, { name: "default" }));
      if (body.providerKey) (await store.setProviderKey(user.id, body.providerKey));
      const requests = [];
      if (!makeAdmin && (body.requestAi || body.requestCredits)) {
        if (body.requestCredits) {
          requests.push((await store.createRequest(user.id, { kind: "credits", credits: body.requestCredits, reason: body.reason })));
        } else {
          requests.push((await store.createRequest(user.id, { kind: "scope", scope: "ai:invoke", reason: body.reason })));
        }
      }
      await setCookie(res, user.id);
      res.status(201).json({ user, apiKey: { ...key, secret }, requests });
    }),
  );

  r.post(
    "/login",
    ah(async (req, res) => {
      const body = parse(z.object({ email: z.string(), password: z.string() }), req.body);
      const user = (await store.authenticate(body.email, body.password));
      if (!user) throw new HttpError(401, "Invalid email or password", "invalid_credentials");
      if (user.status !== "active") throw new HttpError(403, "Account suspended", "suspended");
      await setCookie(res, user.id);
      res.json({ user });
    }),
  );

  r.post("/logout", async (_req, res) => {
    res.clearCookie(SESSION_COOKIE, { path: "/" });
    res.json({ ok: true });
  });

  r.get("/me", async (req, res) => {
    // 200 with user:null when logged out, so the website can probe without console errors.
    if (!req.principal || req.principal.via !== "session") return void res.json({ user: null });
    const user = req.principal.user;
    res.json({ user, ai: await ctx.ai.availability(user.id), approvalScopes: APPROVAL_SCOPES });
  });

  r.post(
    "/password",
    requireSession,
    ah(async (req, res) => {
      const body = parse(z.object({ current: z.string(), next: z.string().min(8) }), req.body);
      const u = req.principal!.user;
      if (!(await store.authenticate(u.email, body.current))) throw new HttpError(401, "Current password is wrong");
      (await store.setPassword(u.id, body.next));
      res.json({ ok: true });
    }),
  );

  return r;
}
