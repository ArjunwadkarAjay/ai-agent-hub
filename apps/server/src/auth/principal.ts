import type { NextFunction, Request, Response } from "express";
import { SignJWT, jwtVerify } from "jose";
import type { Scope } from "@hub/core";
import type { ApiKey, HubStore, User } from "../store.js";
import { HttpError } from "../store.js";

export const SESSION_COOKIE = "hub_session";

/** Who is calling. API-key callers carry the key's effective scopes; session callers carry the user's scopes. */
export interface Principal {
  user: User;
  key?: ApiKey;
  via: "api_key" | "session";
  scopes: Scope[];
}

declare module "express-serve-static-core" {
  interface Request {
    principal?: Principal;
  }
}

export class Sessions {
  private readonly key: Uint8Array;
  constructor(secret: string) {
    this.key = new TextEncoder().encode(`ai-agent-hub:session:${secret}`);
  }
  async issue(userId: string): Promise<string> {
    return new SignJWT({}).setProtectedHeader({ alg: "HS256" }).setSubject(userId).setIssuedAt().setExpirationTime("7d").sign(this.key);
  }
  async verify(token: string): Promise<string | undefined> {
    try {
      const { payload } = await jwtVerify(token, this.key, { algorithms: ["HS256"] });
      return payload.sub;
    } catch {
      return undefined;
    }
  }
}

export function extractApiKey(req: Request): string | undefined {
  const auth = req.headers.authorization;
  if (auth?.startsWith("Bearer ")) {
    const t = auth.slice(7).trim();
    if (t.startsWith("aah_")) return t;
  }
  const x = req.headers["x-api-key"];
  if (typeof x === "string" && x.startsWith("aah_")) return x.trim();
  return undefined;
}

/** Attach req.principal if a valid API key or session cookie is present. Never rejects. */
export function identify(store: HubStore, sessions: Sessions) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const apiKey = extractApiKey(req);
      if (apiKey) {
        const v = (await store.verifyApiKey(apiKey));
        if (v) req.principal = { user: v.user, key: v.key, via: "api_key", scopes: v.scopes };
        else (req as any).invalidApiKey = true;
      } else {
        const token = req.cookies?.[SESSION_COOKIE];
        if (token) {
          const uid = await sessions.verify(token);
          const user = uid ? (await store.getUser(uid)) : undefined;
          if (user && user.status === "active") req.principal = { user, via: "session", scopes: user.scopes };
        }
      }
      next();
    } catch (e) {
      next(e);
    }
  };
}

/** Require an API key (or session) holding `scope`. */
export function requireScope(scope: Scope) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.principal) {
      return next(
        new HttpError(
          401,
          (req as any).invalidApiKey ? "Invalid, revoked or expired API key" : "API key required (Authorization: Bearer aah_...)",
          "unauthorized",
        ),
      );
    }
    if (!req.principal.scopes.includes(scope)) return next(new HttpError(403, `Missing scope ${scope}`, "forbidden"));
    next();
  };
}

/** Require a logged-in web session (key management must not be possible with an API key). */
export function requireSession(req: Request, _res: Response, next: NextFunction) {
  if (!req.principal || req.principal.via !== "session") return next(new HttpError(401, "Login required", "unauthorized"));
  next();
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  if (!req.principal || req.principal.via !== "session") return next(new HttpError(401, "Login required", "unauthorized"));
  if (req.principal.user.role !== "admin") return next(new HttpError(403, "Admin only", "forbidden"));
  next();
}

/** Simple in-memory token bucket per API key / user. */
export function rateLimit(perMinute: number) {
  const buckets = new Map<string, { tokens: number; at: number }>();
  return (req: Request, res: Response, next: NextFunction) => {
    const id = req.principal?.key?.id ?? req.principal?.user.id ?? req.ip ?? "anon";
    const t = Date.now();
    const b = buckets.get(id) ?? { tokens: perMinute, at: t };
    b.tokens = Math.min(perMinute, b.tokens + ((t - b.at) / 60000) * perMinute);
    b.at = t;
    if (b.tokens < 1) {
      res.setHeader("Retry-After", "5");
      return next(new HttpError(429, "Rate limit exceeded", "rate_limited"));
    }
    b.tokens -= 1;
    buckets.set(id, b);
    next();
  };
}
