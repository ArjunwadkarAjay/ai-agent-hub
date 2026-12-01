/**
 * Schema migrations, embedded as strings so the Vercel bundle needs no files on disk.
 * Append new entries; never edit an applied one. Each has a SQLite and a Postgres variant.
 */
const SQLITE_NOW = "(strftime('%Y-%m-%dT%H:%M:%fZ','now'))";
const PG_NOW = `(to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))`;

function init(now: string, serial: string): string {
  return `
CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,            -- always stored lowercase
  name          TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin')),
  status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended')),
  scopes        TEXT NOT NULL DEFAULT '[]',      -- JSON array of scopes granted to the account
  ai_credits    INTEGER NOT NULL DEFAULT 0,      -- hub-funded AI requests remaining
  created_at    TEXT NOT NULL DEFAULT ${now}
);

CREATE TABLE IF NOT EXISTS api_keys (
  id           TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  prefix       TEXT NOT NULL,
  key_hash     TEXT NOT NULL UNIQUE,             -- sha256 of the full key
  scopes       TEXT NOT NULL DEFAULT '[]',       -- effective = key ∩ user scopes
  created_at   TEXT NOT NULL DEFAULT ${now},
  last_used_at TEXT,
  expires_at   TEXT,
  revoked_at   TEXT
);
CREATE INDEX IF NOT EXISTS idx_api_keys_user ON api_keys(user_id);

CREATE TABLE IF NOT EXISTS access_requests (
  id                TEXT PRIMARY KEY,
  user_id           TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind              TEXT NOT NULL CHECK (kind IN ('scope','credits')),
  scope             TEXT,
  credits_requested INTEGER,
  reason            TEXT NOT NULL DEFAULT '',
  status            TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','denied')),
  decided_by        TEXT REFERENCES users(id),
  decided_at        TEXT,
  note              TEXT,
  created_at        TEXT NOT NULL DEFAULT ${now}
);
CREATE INDEX IF NOT EXISTS idx_requests_status ON access_requests(status);

-- Model provider keys. owner = user id (bring-your-own) or 'hub' (admin-configured, funds AI credits).
CREATE TABLE IF NOT EXISTS provider_keys (
  id         TEXT PRIMARY KEY,
  owner      TEXT NOT NULL,
  provider   TEXT NOT NULL CHECK (provider IN ('anthropic','openai','gemini')),
  enc_key    TEXT NOT NULL,                      -- AES-256-GCM, base64(iv|tag|ciphertext)
  last4      TEXT NOT NULL,
  base_url   TEXT,
  model      TEXT,
  created_at TEXT NOT NULL DEFAULT ${now},
  UNIQUE (owner, provider)
);

CREATE TABLE IF NOT EXISTS usage_events (
  id            ${serial},
  user_id       TEXT,
  key_id        TEXT,
  channel       TEXT NOT NULL,                   -- mcp | a2a | rest
  action        TEXT NOT NULL,
  provider      TEXT,
  key_source    TEXT,                            -- byok | hub
  input_tokens  INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  credits       INTEGER NOT NULL DEFAULT 0,
  ok            INTEGER NOT NULL DEFAULT 1,
  created_at    TEXT NOT NULL DEFAULT ${now}
);
CREATE INDEX IF NOT EXISTS idx_usage_user ON usage_events(user_id, created_at);
`;
}

export interface Migration {
  name: string;
  sqlite: string;
  postgres: string;
}

export const MIGRATIONS: Migration[] = [
  {
    name: "001_init",
    sqlite: init(SQLITE_NOW, "INTEGER PRIMARY KEY AUTOINCREMENT"),
    postgres: init(PG_NOW, "SERIAL PRIMARY KEY"),
  },
];
