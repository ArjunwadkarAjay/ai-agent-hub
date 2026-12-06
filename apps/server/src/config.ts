import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
/** Repo root (apps/server/{src|dist} -> ../../..). */
export const REPO_ROOT = path.resolve(here, "../../..");

export interface HubConfig {
  port: number;
  host: string;
  publicUrl: string;
  dataDir: string;
  dbPath: string;
  /** Postgres connection string (e.g. Neon). When set, used instead of SQLite. */
  databaseUrl?: string;
  skillsDir: string;
  webDist: string;
  secret: string;
  adminEmail?: string;
  adminPassword?: string;
  /** If true, the very first account to sign up becomes admin (only when no admin exists). */
  firstUserIsAdmin: boolean;
  rateLimitPerMinute: number;
  corsOrigins: string[] | "*";
  cookieSecure: boolean;
}

/** True when running as a Vercel function (no persistent disk). */
export const ON_VERCEL = Boolean(process.env.VERCEL);

function loadSecret(dataDir: string): string {
  if (process.env.HUB_SECRET) return process.env.HUB_SECRET;
  if (ON_VERCEL) throw new Error("HUB_SECRET must be set on Vercel (it signs sessions and encrypts stored model keys).");
  // Dev convenience: persist a random secret so sessions/encrypted keys survive restarts.
  const file = path.join(dataDir, ".hub-secret");
  if (fs.existsSync(file)) return fs.readFileSync(file, "utf8").trim();
  const s = crypto.randomBytes(32).toString("base64url");
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(file, s, { mode: 0o600 });
  console.warn(`[hub] HUB_SECRET not set — generated one at ${file}. Set HUB_SECRET in production.`);
  return s;
}

export function loadConfig(overrides: Partial<HubConfig> = {}): HubConfig {
  const port = Number(process.env.PORT ?? 8787);
  const dataDir = overrides.dataDir ?? path.resolve(process.env.DATA_DIR ?? (ON_VERCEL ? "/tmp/hub-data" : path.join(REPO_ROOT, "data")));
  const cors = process.env.CORS_ORIGINS ?? "*";
  // On Vercel default to the project's production domain (one-click deploys set no PUBLIC_URL).
  const vercelUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL ?? process.env.VERCEL_URL;
  const publicUrl = (process.env.PUBLIC_URL ?? (ON_VERCEL && vercelUrl ? `https://${vercelUrl}` : `http://localhost:${port}`)).replace(/\/$/, "");
  return {
    port,
    host: process.env.HOST ?? "0.0.0.0",
    publicUrl,
    dataDir,
    dbPath: process.env.DB_PATH ?? path.join(dataDir, "hub.db"),
    databaseUrl: process.env.DATABASE_URL || process.env.POSTGRES_URL || undefined,
    skillsDir: path.resolve(process.env.SKILLS_DIR ?? path.join(REPO_ROOT, "skills")),
    webDist: path.resolve(process.env.WEB_DIST ?? path.join(REPO_ROOT, "apps", "web", "dist")),
    secret: overrides.secret ?? loadSecret(dataDir),
    adminEmail: process.env.ADMIN_EMAIL,
    adminPassword: process.env.ADMIN_PASSWORD,
    firstUserIsAdmin: (process.env.FIRST_USER_IS_ADMIN ?? "true") === "true",
    rateLimitPerMinute: Number(process.env.RATE_LIMIT_PER_MINUTE ?? 120),
    corsOrigins: cors === "*" ? "*" : cors.split(",").map((s) => s.trim()),
    cookieSecure: (process.env.COOKIE_SECURE ?? String(ON_VERCEL || publicUrl.startsWith("https://"))) === "true",
    ...overrides,
  };
}
