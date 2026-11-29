import { ALL_SCOPES, FREE_SCOPES, type ProviderName, type Scope } from "@hub/core";
import type { DB } from "./db/index.js";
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

/** Data access layer for accounts, keys, approvals, provider keys and usage. */
export class HubStore {
  readonly box: SecretBox;
  constructor(
    readonly db: DB,
    secret: string,
  ) {
    this.box = new SecretBox(secret);
  }

  // ---------- users ----------
  createUser(input: { email: string; password: string; name?: string; role?: "user" | "admin" }): User {
    const email = input.email.trim().toLowerCase();
    if (this.db.prepare("SELECT 1 FROM users WHERE email = ?").get(email)) throw new HttpError(409, "Email already registered", "email_taken");
    const id = newId("usr");
    const role = input.role ?? "user";
    const scopes = role === "admin" ? ALL_SCOPES : FREE_SCOPES;
    this.db
      .prepare("INSERT INTO users (id, email, name, password_hash, role, scopes) VALUES (?, ?, ?, ?, ?, ?)")
      .run(id, email, input.name ?? "", hashPassword(input.password), role, JSON.stringify(scopes));
    return this.getUser(id)!;
  }

  getUser(id: string): User | undefined {
    const r = this.db.prepare("SELECT * FROM users WHERE id = ?").get(id) as Row | undefined;
    return r ? toUser(r) : undefined;
  }

  authenticate(email: string, password: string): User | undefined {
    const r = this.db.prepare("SELECT * FROM users WHERE email = ?").get(email.trim().toLowerCase()) as Row | undefined;
    if (!r || !verifyPassword(password, r.password_hash)) return undefined;
    return toUser(r);
  }

  listUsers(): User[] {
    return (this.db.prepare("SELECT * FROM users ORDER BY created_at DESC").all() as Row[]).map(toUser);
  }

  countAdmins(): number {
    return this.db.prepare("SELECT COUNT(*) FROM users WHERE role = 'admin'").pluck().get() as number;
  }

  updateUser(id: string, patch: Partial<Pick<User, "role" | "status" | "scopes" | "aiCredits" | "name">>): User {
    const u = this.getUser(id);
    if (!u) throw new HttpError(404, "User not found");
    const next = { ...u, ...patch };
    this.db
      .prepare("UPDATE users SET role = ?, status = ?, scopes = ?, ai_credits = ?, name = ? WHERE id = ?")
      .run(next.role, next.status, JSON.stringify(sanitizeScopes(next.scopes)), Math.max(0, Math.floor(next.aiCredits)), next.name, id);
    return this.getUser(id)!;
  }

  setPassword(id: string, password: string): void {
    this.db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(hashPassword(password), id);
  }

  /** Atomically consume one hub AI credit. Returns false if none left. */
  consumeCredit(userId: string, amount = 1): boolean {
    const r = this.db.prepare("UPDATE users SET ai_credits = ai_credits - ? WHERE id = ? AND ai_credits >= ?").run(amount, userId, amount);
    return r.changes === 1;
  }

  refundCredit(userId: string, amount = 1): void {
    this.db.prepare("UPDATE users SET ai_credits = ai_credits + ? WHERE id = ?").run(amount, userId);
  }

  // ---------- api keys ----------
  createApiKey(userId: string, input: { name: string; scopes?: Scope[]; expiresAt?: string | null }): { key: ApiKey; secret: string } {
    const user = this.getUser(userId);
    if (!user) throw new HttpError(404, "User not found");
    const requested = input.scopes ? sanitizeScopes(input.scopes) : user.scopes;
    const notHeld = requested.filter((s) => !user.scopes.includes(s));
    if (notHeld.length) throw new HttpError(403, `You do not hold scope(s): ${notHeld.join(", ")}. Request access first.`, "scope_not_held");
    const secret = newApiKey();
    const id = newId("key");
    this.db
      .prepare("INSERT INTO api_keys (id, user_id, name, prefix, key_hash, scopes, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .run(id, userId, input.name || "default", secret.slice(0, 12), sha256(secret), JSON.stringify(requested), input.expiresAt ?? null);
    return { key: this.getApiKey(id)!, secret };
  }

  getApiKey(id: string): ApiKey | undefined {
    const r = this.db.prepare("SELECT * FROM api_keys WHERE id = ?").get(id) as Row | undefined;
    return r ? toKey(r) : undefined;
  }

  listApiKeys(userId?: string): ApiKey[] {
    const rows = userId
      ? this.db.prepare("SELECT * FROM api_keys WHERE user_id = ? ORDER BY created_at DESC").all(userId)
      : this.db.prepare("SELECT * FROM api_keys ORDER BY created_at DESC").all();
    return (rows as Row[]).map(toKey);
  }

  updateApiKeyScopes(id: string, scopes: Scope[]): ApiKey {
    this.db.prepare("UPDATE api_keys SET scopes = ? WHERE id = ?").run(JSON.stringify(sanitizeScopes(scopes)), id);
    const k = this.getApiKey(id);
    if (!k) throw new HttpError(404, "Key not found");
    return k;
  }

  revokeApiKey(id: string): void {
    this.db.prepare("UPDATE api_keys SET revoked_at = COALESCE(revoked_at, ?) WHERE id = ?").run(now(), id);
  }

  /** Resolve a presented secret into (user, key, effective scopes) or undefined. */
  verifyApiKey(secret: string): { user: User; key: ApiKey; scopes: Scope[] } | undefined {
    const r = this.db.prepare("SELECT * FROM api_keys WHERE key_hash = ?").get(sha256(secret)) as Row | undefined;
    if (!r) return undefined;
    const key = toKey(r);
    if (key.revokedAt) return undefined;
    if (key.expiresAt && Date.parse(key.expiresAt) < Date.now()) return undefined;
    const user = this.getUser(key.userId);
    if (!user || user.status !== "active") return undefined;
    this.db.prepare("UPDATE api_keys SET last_used_at = ? WHERE id = ?").run(now(), key.id);
    return { user, key, scopes: key.scopes.filter((s) => user.scopes.includes(s)) };
  }

  // ---------- access requests ----------
  createRequest(userId: string, input: { kind: "scope" | "credits"; scope?: Scope; credits?: number; reason?: string }): AccessRequest {
    const existing = this.db
      .prepare("SELECT id FROM access_requests WHERE user_id = ? AND kind = ? AND COALESCE(scope,'') = ? AND status = 'pending'")
      .get(userId, input.kind, input.scope ?? "") as Row | undefined;
    if (existing) throw new HttpError(409, "You already have a pending request of this kind", "request_pending");
    const id = newId("req");
    this.db
      .prepare("INSERT INTO access_requests (id, user_id, kind, scope, credits_requested, reason) VALUES (?, ?, ?, ?, ?, ?)")
      .run(id, userId, input.kind, input.scope ?? null, input.credits ?? null, input.reason ?? "");
    return this.getRequest(id)!;
  }

  getRequest(id: string): AccessRequest | undefined {
    const r = this.db
      .prepare("SELECT r.*, u.email FROM access_requests r JOIN users u ON u.id = r.user_id WHERE r.id = ?")
      .get(id) as Row | undefined;
    return r ? toReq(r) : undefined;
  }

  listRequests(filter: { userId?: string; status?: string } = {}): AccessRequest[] {
    const where: string[] = [];
    const args: unknown[] = [];
    if (filter.userId) (where.push("r.user_id = ?"), args.push(filter.userId));
    if (filter.status) (where.push("r.status = ?"), args.push(filter.status));
    const sql = `SELECT r.*, u.email FROM access_requests r JOIN users u ON u.id = r.user_id ${
      where.length ? "WHERE " + where.join(" AND ") : ""
    } ORDER BY r.created_at DESC`;
    return (this.db.prepare(sql).all(...args) as Row[]).map(toReq);
  }

  /** Approve/deny a request. Approving a scope request grants the scope to the user;
   *  approving credits adds `credits` (default: requested amount) to their balance. */
  decideRequest(id: string, adminId: string, decision: { approve: boolean; credits?: number; note?: string }): AccessRequest {
    const req = this.getRequest(id);
    if (!req) throw new HttpError(404, "Request not found");
    if (req.status !== "pending") throw new HttpError(409, "Request already decided");
    this.db.transaction(() => {
      if (decision.approve) {
        const user = this.getUser(req.userId)!;
        if (req.kind === "scope" && req.scope) {
          this.updateUser(user.id, { scopes: [...new Set([...user.scopes, req.scope])] });
        } else if (req.kind === "credits") {
          const credits = decision.credits ?? req.creditsRequested ?? 0;
          // Credits are only usable with the AI scope, so granting credits also grants ai:invoke.
          this.updateUser(user.id, {
            aiCredits: user.aiCredits + credits,
            scopes: [...new Set([...user.scopes, "ai:invoke" as Scope])],
          });
        }
      }
      this.db
        .prepare("UPDATE access_requests SET status = ?, decided_by = ?, decided_at = ?, note = ? WHERE id = ?")
        .run(decision.approve ? "approved" : "denied", adminId, now(), decision.note ?? null, id);
    })();
    return this.getRequest(id)!;
  }

  // ---------- provider keys ----------
  setProviderKey(owner: string, input: { provider: ProviderName; apiKey: string; baseUrl?: string | null; model?: string | null }): ProviderKeyInfo {
    const enc = this.box.encrypt(input.apiKey);
    this.db
      .prepare(
        `INSERT INTO provider_keys (id, owner, provider, enc_key, last4, base_url, model) VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(owner, provider) DO UPDATE SET enc_key = excluded.enc_key, last4 = excluded.last4,
           base_url = excluded.base_url, model = excluded.model, created_at = excluded.created_at`,
      )
      .run(newId("pk"), owner, input.provider, enc, input.apiKey.slice(-4), input.baseUrl || null, input.model || null);
    return this.listProviderKeys(owner).find((p) => p.provider === input.provider)!;
  }

  listProviderKeys(owner: string): ProviderKeyInfo[] {
    return (this.db.prepare("SELECT * FROM provider_keys WHERE owner = ? ORDER BY provider").all(owner) as Row[]).map(toProv);
  }

  deleteProviderKey(owner: string, provider: ProviderName): void {
    this.db.prepare("DELETE FROM provider_keys WHERE owner = ? AND provider = ?").run(owner, provider);
  }

  /** Decrypted credentials (server-side only — never return to clients). */
  getProviderSecret(owner: string, provider: ProviderName): { apiKey: string; baseUrl?: string; model?: string } | undefined {
    const r = this.db.prepare("SELECT * FROM provider_keys WHERE owner = ? AND provider = ?").get(owner, provider) as Row | undefined;
    if (!r) return undefined;
    return { apiKey: this.box.decrypt(r.enc_key), baseUrl: r.base_url ?? undefined, model: r.model ?? undefined };
  }

  // ---------- usage ----------
  recordUsage(e: {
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
  }): void {
    this.db
      .prepare(
        `INSERT INTO usage_events (user_id, key_id, channel, action, provider, key_source, input_tokens, output_tokens, credits, ok)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        e.userId ?? null,
        e.keyId ?? null,
        e.channel,
        e.action,
        e.provider ?? null,
        e.keySource ?? null,
        e.inputTokens ?? 0,
        e.outputTokens ?? 0,
        e.credits ?? 0,
        e.ok === false ? 0 : 1,
      );
  }

  usageSummary(userId?: string) {
    const where = userId ? "WHERE user_id = ?" : "";
    const args = userId ? [userId] : [];
    const totals = this.db
      .prepare(
        `SELECT COUNT(*) AS calls, COALESCE(SUM(input_tokens),0) AS inputTokens, COALESCE(SUM(output_tokens),0) AS outputTokens,
                COALESCE(SUM(credits),0) AS credits FROM usage_events ${where}`,
      )
      .get(...args);
    const byAction = this.db
      .prepare(`SELECT channel, action, COUNT(*) AS calls FROM usage_events ${where} GROUP BY channel, action ORDER BY calls DESC LIMIT 50`)
      .all(...args);
    const recent = this.db
      .prepare(`SELECT * FROM usage_events ${where} ORDER BY id DESC LIMIT 25`)
      .all(...args);
    return { totals, byAction, recent };
  }
}
