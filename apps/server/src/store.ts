import { ALL_SCOPES, FREE_SCOPES, type ProviderName, type Scope } from "@hub/core";
import type { Db } from "./db/index.js";
import { hashPassword, newApiKey, newId, SecretBox, sha256, verifyPassword } from "./auth/crypto.js";

export interface User {
  id: string;
  email: string;
  name: string;
  role: "user" | "admin";
  status: "active" | "suspended";
  scopes: Scope[];
  aiCredits: number;
  createdAt: string;
}

export interface ApiKey {
  id: string;
  userId: string;
  name: string;
  prefix: string;
  scopes: Scope[];
  createdAt: string;
  lastUsedAt: string | null;
  expiresAt: string | null;
  revokedAt: string | null;
}

export interface AccessRequest {
  id: string;
  userId: string;
  userEmail?: string;
  kind: "scope" | "credits";
  scope: Scope | null;
  creditsRequested: number | null;
  reason: string;
  status: "pending" | "approved" | "denied";
  decidedBy: string | null;
  decidedAt: string | null;
  note: string | null;
  createdAt: string;
}

export interface ProviderKeyInfo {
  id: string;
  owner: string;
  provider: ProviderName;
  last4: string;
  baseUrl: string | null;
  model: string | null;
  createdAt: string;
}

type Row = Record<string, any>;
const json = (s: string) => JSON.parse(s) as any;
const now = () => new Date().toISOString();

const toUser = (r: Row): User => ({
  id: r.id,
  email: r.email,
  name: r.name,
  role: r.role,
  status: r.status,
  scopes: json(r.scopes),
  aiCredits: r.ai_credits,
  createdAt: r.created_at,
});
const toKey = (r: Row): ApiKey => ({
  id: r.id,
  userId: r.user_id,
  name: r.name,
  prefix: r.prefix,
  scopes: json(r.scopes),
  createdAt: r.created_at,
  lastUsedAt: r.last_used_at,
  expiresAt: r.expires_at,
  revokedAt: r.revoked_at,
});
const toReq = (r: Row): AccessRequest => ({
  id: r.id,
  userId: r.user_id,
  userEmail: r.email ?? undefined,
  kind: r.kind,
  scope: r.scope,
  creditsRequested: r.credits_requested,
  reason: r.reason,
  status: r.status,
  decidedBy: r.decided_by,
  decidedAt: r.decided_at,
  note: r.note,
  createdAt: r.created_at,
});
const toProv = (r: Row): ProviderKeyInfo => ({
  id: r.id,
  owner: r.owner,
  provider: r.provider,
  last4: r.last4,
  baseUrl: r.base_url,
  model: r.model,
  createdAt: r.created_at,
});

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code = "error",
  ) {
    super(message);
  }
}

export const sanitizeScopes = (s: unknown): Scope[] =>
  Array.isArray(s) ? ([...new Set(s)].filter((x) => ALL_SCOPES.includes(x as Scope)) as Scope[]) : [];

/** Data access layer for accounts, keys, approvals, provider keys and usage. Works on SQLite and Postgres. */
export class HubStore {
  readonly box: SecretBox;
  constructor(
    readonly db: Db,
    secret: string,
  ) {
    this.box = new SecretBox(secret);
  }

  // ---------- users ----------
  async createUser(input: { email: string; password: string; name?: string; role?: "user" | "admin" }): Promise<User> {
    const email = input.email.trim().toLowerCase();
    if (await this.db.get("SELECT 1 AS x FROM users WHERE email = ?", email)) throw new HttpError(409, "Email already registered", "email_taken");
    const id = newId("usr");
    const role = input.role ?? "user";
    const scopes = role === "admin" ? ALL_SCOPES : FREE_SCOPES;
    await this.db.run(
      "INSERT INTO users (id, email, name, password_hash, role, scopes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      id, email, input.name ?? "", hashPassword(input.password), role, JSON.stringify(scopes), now(),
    );
    return (await this.getUser(id))!;
  }

  async getUser(id: string): Promise<User | undefined> {
    const r = await this.db.get("SELECT * FROM users WHERE id = ?", id);
    return r ? toUser(r) : undefined;
  }

  async authenticate(email: string, password: string): Promise<User | undefined> {
    const r = await this.db.get("SELECT * FROM users WHERE email = ?", email.trim().toLowerCase());
    if (!r || !verifyPassword(password, r.password_hash)) return undefined;
    return toUser(r);
  }

  async listUsers(): Promise<User[]> {
    return (await this.db.all("SELECT * FROM users ORDER BY created_at DESC")).map(toUser);
  }

  async countAdmins(): Promise<number> {
    const r = await this.db.get<{ n: number }>("SELECT CAST(COUNT(*) AS INTEGER) AS n FROM users WHERE role = 'admin'");
    return Number(r?.n ?? 0);
  }

  async updateUser(id: string, patch: Partial<Pick<User, "role" | "status" | "scopes" | "aiCredits" | "name">>, db: Db = this.db): Promise<User> {
    const r = await db.get("SELECT * FROM users WHERE id = ?", id);
    if (!r) throw new HttpError(404, "User not found");
    const next = { ...toUser(r), ...patch };
    await db.run(
      "UPDATE users SET role = ?, status = ?, scopes = ?, ai_credits = ?, name = ? WHERE id = ?",
      next.role, next.status, JSON.stringify(sanitizeScopes(next.scopes)), Math.max(0, Math.floor(next.aiCredits)), next.name, id,
    );
    return toUser((await db.get("SELECT * FROM users WHERE id = ?", id))!);
  }

  async setPassword(id: string, password: string): Promise<void> {
    await this.db.run("UPDATE users SET password_hash = ? WHERE id = ?", hashPassword(password), id);
  }

  /** Atomically consume hub AI credits. Returns false if not enough are left. */
  async consumeCredit(userId: string, amount = 1): Promise<boolean> {
    return (await this.db.run("UPDATE users SET ai_credits = ai_credits - ? WHERE id = ? AND ai_credits >= ?", amount, userId, amount)) === 1;
  }

  async refundCredit(userId: string, amount = 1): Promise<void> {
    await this.db.run("UPDATE users SET ai_credits = ai_credits + ? WHERE id = ?", amount, userId);
  }

  // ---------- api keys ----------
  async createApiKey(userId: string, input: { name: string; scopes?: Scope[]; expiresAt?: string | null }): Promise<{ key: ApiKey; secret: string }> {
    const user = await this.getUser(userId);
    if (!user) throw new HttpError(404, "User not found");
    const requested = input.scopes ? sanitizeScopes(input.scopes) : user.scopes;
    const notHeld = requested.filter((s) => !user.scopes.includes(s));
    if (notHeld.length) throw new HttpError(403, `You do not hold scope(s): ${notHeld.join(", ")}. Request access first.`, "scope_not_held");
    const secret = newApiKey();
    const id = newId("key");
    await this.db.run(
      "INSERT INTO api_keys (id, user_id, name, prefix, key_hash, scopes, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      id, userId, input.name || "default", secret.slice(0, 12), sha256(secret), JSON.stringify(requested), input.expiresAt ?? null, now(),
    );
    return { key: (await this.getApiKey(id))!, secret };
  }

  async getApiKey(id: string): Promise<ApiKey | undefined> {
    const r = await this.db.get("SELECT * FROM api_keys WHERE id = ?", id);
    return r ? toKey(r) : undefined;
  }

  async listApiKeys(userId?: string): Promise<ApiKey[]> {
    const rows = userId
      ? await this.db.all("SELECT * FROM api_keys WHERE user_id = ? ORDER BY created_at DESC", userId)
      : await this.db.all("SELECT * FROM api_keys ORDER BY created_at DESC");
    return rows.map(toKey);
  }

  async updateApiKeyScopes(id: string, scopes: Scope[]): Promise<ApiKey> {
    await this.db.run("UPDATE api_keys SET scopes = ? WHERE id = ?", JSON.stringify(sanitizeScopes(scopes)), id);
    const k = await this.getApiKey(id);
    if (!k) throw new HttpError(404, "Key not found");
    return k;
  }

  async revokeApiKey(id: string): Promise<void> {
    await this.db.run("UPDATE api_keys SET revoked_at = COALESCE(revoked_at, ?) WHERE id = ?", now(), id);
  }

  /** Resolve a presented secret into (user, key, effective scopes) or undefined. */
  async verifyApiKey(secret: string): Promise<{ user: User; key: ApiKey; scopes: Scope[] } | undefined> {
    const r = await this.db.get("SELECT * FROM api_keys WHERE key_hash = ?", sha256(secret));
    if (!r) return undefined;
    const key = toKey(r);
    if (key.revokedAt) return undefined;
    if (key.expiresAt && Date.parse(key.expiresAt) < Date.now()) return undefined;
    const user = await this.getUser(key.userId);
    if (!user || user.status !== "active") return undefined;
    await this.db.run("UPDATE api_keys SET last_used_at = ? WHERE id = ?", now(), key.id);
    return { user, key, scopes: key.scopes.filter((s) => user.scopes.includes(s)) };
  }

  // ---------- access requests ----------
  async createRequest(userId: string, input: { kind: "scope" | "credits"; scope?: Scope; credits?: number; reason?: string }): Promise<AccessRequest> {
    const existing = await this.db.get(
      "SELECT id FROM access_requests WHERE user_id = ? AND kind = ? AND COALESCE(scope,'') = ? AND status = 'pending'",
      userId, input.kind, input.scope ?? "",
    );
    if (existing) throw new HttpError(409, "You already have a pending request of this kind", "request_pending");
    const id = newId("req");
    await this.db.run(
      "INSERT INTO access_requests (id, user_id, kind, scope, credits_requested, reason, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      id, userId, input.kind, input.scope ?? null, input.credits ?? null, input.reason ?? "", now(),
    );
    return (await this.getRequest(id))!;
  }

  async getRequest(id: string, db: Db = this.db): Promise<AccessRequest | undefined> {
    const r = await db.get("SELECT r.*, u.email FROM access_requests r JOIN users u ON u.id = r.user_id WHERE r.id = ?", id);
    return r ? toReq(r) : undefined;
  }

  async listRequests(filter: { userId?: string; status?: string } = {}): Promise<AccessRequest[]> {
    const where: string[] = [];
    const args: unknown[] = [];
    if (filter.userId) (where.push("r.user_id = ?"), args.push(filter.userId));
    if (filter.status) (where.push("r.status = ?"), args.push(filter.status));
    const sql = `SELECT r.*, u.email FROM access_requests r JOIN users u ON u.id = r.user_id ${
      where.length ? "WHERE " + where.join(" AND ") : ""
    } ORDER BY r.created_at DESC`;
    return (await this.db.all(sql, ...args)).map(toReq);
  }

  /** Approve/deny a request. Approving a scope request grants the scope to the user;
   *  approving credits adds `credits` (default: requested amount) to their balance. */
  async decideRequest(id: string, adminId: string, decision: { approve: boolean; credits?: number; note?: string }): Promise<AccessRequest> {
    return this.db.tx(async (tx) => {
      const req = await this.getRequest(id, tx);
      if (!req) throw new HttpError(404, "Request not found");
      if (req.status !== "pending") throw new HttpError(409, "Request already decided");
      if (decision.approve) {
        const user = toUser((await tx.get("SELECT * FROM users WHERE id = ?", req.userId))!);
        if (req.kind === "scope" && req.scope) {
          await this.updateUser(user.id, { scopes: [...new Set([...user.scopes, req.scope])] }, tx);
        } else if (req.kind === "credits") {
          const credits = decision.credits ?? req.creditsRequested ?? 0;
          // Credits are only usable with the AI scope, so granting credits also grants ai:invoke.
          await this.updateUser(user.id, { aiCredits: user.aiCredits + credits, scopes: [...new Set([...user.scopes, "ai:invoke" as Scope])] }, tx);
        }
      }
      await tx.run(
        "UPDATE access_requests SET status = ?, decided_by = ?, decided_at = ?, note = ? WHERE id = ?",
        decision.approve ? "approved" : "denied", adminId, now(), decision.note ?? null, id,
      );
      return (await this.getRequest(id, tx))!;
    });
  }

  // ---------- provider keys ----------
  async setProviderKey(owner: string, input: { provider: ProviderName; apiKey: string; baseUrl?: string | null; model?: string | null }): Promise<ProviderKeyInfo> {
    await this.db.run(
      `INSERT INTO provider_keys (id, owner, provider, enc_key, last4, base_url, model, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(owner, provider) DO UPDATE SET enc_key = excluded.enc_key, last4 = excluded.last4,
         base_url = excluded.base_url, model = excluded.model, created_at = excluded.created_at`,
      newId("pk"), owner, input.provider, this.box.encrypt(input.apiKey), input.apiKey.slice(-4), input.baseUrl || null, input.model || null, now(),
    );
    return (await this.listProviderKeys(owner)).find((p) => p.provider === input.provider)!;
  }

  async listProviderKeys(owner: string): Promise<ProviderKeyInfo[]> {
    return (await this.db.all("SELECT * FROM provider_keys WHERE owner = ? ORDER BY provider", owner)).map(toProv);
  }

  async deleteProviderKey(owner: string, provider: ProviderName): Promise<void> {
    await this.db.run("DELETE FROM provider_keys WHERE owner = ? AND provider = ?", owner, provider);
  }

  /** Decrypted credentials (server-side only — never return to clients). */
  async getProviderSecret(owner: string, provider: ProviderName): Promise<{ apiKey: string; baseUrl?: string; model?: string } | undefined> {
    const r = await this.db.get("SELECT * FROM provider_keys WHERE owner = ? AND provider = ?", owner, provider);
    if (!r) return undefined;
    return { apiKey: this.box.decrypt(r.enc_key), baseUrl: r.base_url ?? undefined, model: r.model ?? undefined };
  }

  // ---------- usage ----------
  async recordUsage(e: {
    userId?: string;
    keyId?: string;
    channel: "mcp" | "a2a" | "rest";
    action: string;
    provider?: string;
    keySource?: "byok" | "hub";
    inputTokens?: number;
    outputTokens?: number;
    credits?: number;
    ok?: boolean;
  }): Promise<void> {
    await this.db.run(
      `INSERT INTO usage_events (user_id, key_id, channel, action, provider, key_source, input_tokens, output_tokens, credits, ok, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      e.userId ?? null, e.keyId ?? null, e.channel, e.action, e.provider ?? null, e.keySource ?? null,
      e.inputTokens ?? 0, e.outputTokens ?? 0, e.credits ?? 0, e.ok === false ? 0 : 1, now(),
    );
  }

  /** Fire-and-forget usage logging for hot paths (never fails the request). */
  logUsage(e: Parameters<HubStore["recordUsage"]>[0]): void {
    this.recordUsage(e).catch((err) => console.error("[hub] usage log failed:", err));
  }

  async usageSummary(userId?: string) {
    const where = userId ? "WHERE user_id = ?" : "";
    const args = userId ? [userId] : [];
    const t = await this.db.get(
      `SELECT CAST(COUNT(*) AS INTEGER) AS calls, CAST(COALESCE(SUM(input_tokens),0) AS INTEGER) AS "inputTokens",
              CAST(COALESCE(SUM(output_tokens),0) AS INTEGER) AS "outputTokens", CAST(COALESCE(SUM(credits),0) AS INTEGER) AS credits
       FROM usage_events ${where}`,
      ...args,
    );
    const totals = { calls: Number(t?.calls ?? 0), inputTokens: Number(t?.inputTokens ?? 0), outputTokens: Number(t?.outputTokens ?? 0), credits: Number(t?.credits ?? 0) };
    const byAction = (
      await this.db.all(
        `SELECT channel, action, CAST(COUNT(*) AS INTEGER) AS calls FROM usage_events ${where} GROUP BY channel, action ORDER BY calls DESC LIMIT 50`,
        ...args,
      )
    ).map((r) => ({ ...r, calls: Number(r.calls) }));
    const recent = await this.db.all(`SELECT * FROM usage_events ${where} ORDER BY id DESC LIMIT 25`, ...args);
    return { totals, byAction, recent };
  }
}
