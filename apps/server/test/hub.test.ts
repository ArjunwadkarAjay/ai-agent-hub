import path from "node:path";
import os from "node:os";
import fs from "node:fs";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { Client as McpClient } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { ClientFactory, JsonRpcTransportFactory } from "@a2a-js/sdk/client";
import { Role } from "@a2a-js/sdk";
import { registerProvider } from "@hub/core";
import { createApp, createContext } from "../src/app.js";
import { SecretBox } from "../src/auth/crypto.js";

// Mock LLM so tests never hit the network.
const seen: { apiKey: string; prompt: string }[] = [];
registerProvider({
  name: "anthropic",
  async complete(req, creds) {
    seen.push({ apiKey: creds.apiKey, prompt: req.prompt });
    return { text: `echo: ${req.prompt}`, provider: "anthropic", model: "mock", usage: { inputTokens: 3, outputTokens: 4 } };
  },
});

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hub-test-"));
// With DATABASE_URL set (CI's postgres job) the same suite runs against Postgres on a clean schema.
if (process.env.DATABASE_URL) {
  const { default: pg } = await import("pg");
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  await c.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  await c.end();
}
const ctx = await createContext({ dataDir, dbPath: ":memory:", secret: "test-secret", publicUrl: "http://127.0.0.1" });
const app = createApp(ctx);
let server: Server;
let base: string;

const signup = async (email: string, extra: object = {}) => {
  const agent = request.agent(app);
  const res = await agent.post("/api/auth/signup").send({ email, password: "password123", ...extra });
  expect(res.status).toBe(201);
  return { agent, key: res.body.apiKey.secret as string, user: res.body.user };
};

let admin: Awaited<ReturnType<typeof signup>>;
let dev: Awaited<ReturnType<typeof signup>>;

beforeAll(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  admin = await signup("admin@example.com");
  dev = await signup("dev@example.com", { requestCredits: 5, reason: "trying the agent" });
});
afterAll(async () => {
  server?.close();
  await ctx.store.db.close();
});

describe("accounts & keys", () => {
  it("first user is admin, later users get free scopes only", () => {
    expect(admin.user.role).toBe("admin");
    expect(dev.user.role).toBe("user");
    expect(dev.user.scopes).toEqual(["skills:read", "tools:basic", "a2a:basic"]);
  });

  it("rejects missing / bad keys", async () => {
    expect((await request(app).post("/api/tools/uuid_generate").send({})).status).toBe(401);
    expect((await request(app).get("/api/skills/debug").set("Authorization", "Bearer aah_nope")).status).toBe(401);
  });

  it("free key can read skills and run tools", async () => {
    const s = await request(app).get("/api/skills/debug").set("Authorization", `Bearer ${dev.key}`);
    expect(s.status).toBe(200);
    expect(s.body.skill.body).toContain("Reproduce");
    const t = await request(app).post("/api/tools/hash").set("X-API-Key", dev.key).send({ text: "abc", algorithm: "md5" });
    expect(t.body.result.digest).toBe("900150983cd24fb0d6963f7d28e17f72");
  });

  it("users can only mint keys with scopes they hold; keys are scoped", async () => {
    const bad = await dev.agent.post("/api/account/keys").send({ name: "ai", scopes: ["ai:invoke"] });
    expect(bad.status).toBe(403);
    const ok = await dev.agent.post("/api/account/keys").send({ name: "skills-only", scopes: ["skills:read"] });
    expect(ok.status).toBe(201);
    const k = ok.body.secret;
    expect((await request(app).get("/api/skills/debug").set("Authorization", `Bearer ${k}`)).status).toBe(200);
    expect((await request(app).post("/api/tools/uuid_generate").set("Authorization", `Bearer ${k}`).send({})).status).toBe(403);
    // revoke
    await dev.agent.delete(`/api/account/keys/${ok.body.key.id}`);
    expect((await request(app).get("/api/skills/debug").set("Authorization", `Bearer ${k}`)).status).toBe(401);
  });

  it("API keys cannot manage accounts", async () => {
    expect((await request(app).get("/api/account/keys").set("Authorization", `Bearer ${dev.key}`)).status).toBe(401);
    expect((await dev.agent.get("/api/admin/users")).status).toBe(403);
  });
});

describe("AI access with approval", () => {
  it("is forbidden before approval", async () => {
    const r = await request(app).post("/api/ask").set("Authorization", `Bearer ${dev.key}`).send({ prompt: "hi" });
    expect(r.status).toBe(403);
  });

  it("admin approves credits; user uses hub key and credits decrease", async () => {
    const pending = await admin.agent.get("/api/admin/requests?status=pending");
    const req = pending.body.requests.find((r: any) => r.userEmail === "dev@example.com");
    expect(req.kind).toBe("credits");

    // Without a hub provider key there is nothing to fund credits.
    await admin.agent.post(`/api/admin/requests/${req.id}/decision`).send({ approve: true, credits: 2 });
    const me = await dev.agent.get("/api/auth/me");
    expect(me.body.user.scopes).toContain("ai:invoke");
    expect(me.body.user.aiCredits).toBe(2);

    // Existing key gains ai:invoke only if the key's scopes include it — mint a new one.
    const k = (await dev.agent.post("/api/account/keys").send({ name: "ai" })).body.secret;
    expect((await request(app).post("/api/ask").set("Authorization", `Bearer ${k}`).send({ prompt: "hi" })).status).toBe(402);

    await admin.agent.put("/api/admin/providers/anthropic").send({ apiKey: "sk-hub-key-123456" });
    const ok = await request(app).post("/api/ask").set("Authorization", `Bearer ${k}`).send({ prompt: "hello" });
    expect(ok.status).toBe(200);
    expect(ok.body.text).toBe("echo: hello");
    expect(ok.body.keySource).toBe("hub");
    expect(seen.at(-1)!.apiKey).toBe("sk-hub-key-123456");
    expect((await dev.agent.get("/api/auth/me")).body.user.aiCredits).toBe(1);
  });

  it("BYOK key is preferred and does not consume credits", async () => {
    await dev.agent.put("/api/account/provider-keys/anthropic").send({ apiKey: "sk-user-own-999" });
    const list = await dev.agent.get("/api/account/provider-keys");
    expect(list.body.providerKeys[0].last4).toBe("-999");
    expect(JSON.stringify(list.body)).not.toContain("sk-user-own");
    const k = (await dev.agent.post("/api/account/keys").send({ name: "ai2" })).body.secret;
    const r = await request(app).post("/api/ask").set("Authorization", `Bearer ${k}`).send({ prompt: "x", skill: "debug" });
    expect(r.body.keySource).toBe("byok");
    expect(seen.at(-1)!.apiKey).toBe("sk-user-own-999");
    expect((await dev.agent.get("/api/auth/me")).body.user.aiCredits).toBe(1);
  });

  it("secret box round-trips and is not plaintext", () => {
    const box = new SecretBox("s");
    const enc = box.encrypt("sk-abc");
    expect(enc).not.toContain("sk-abc");
    expect(box.decrypt(enc)).toBe("sk-abc");
  });
});

describe("MCP endpoint", () => {
  const connect = async (key: string) => {
    const client = new McpClient({ name: "test", version: "1.0.0" });
    await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`), { requestInit: { headers: { Authorization: `Bearer ${key}` } } }));
    return client;
  };

  it("lists tools, prompts, resources filtered by scope and calls a tool", async () => {
    const c = await connect(dev.key);
    const tools = (await c.listTools()).tools.map((t) => t.name);
    expect(tools).toContain("semver_compare");
    expect(tools).not.toContain("ask_agent"); // default key was minted before AI approval
    const prompts = (await c.listPrompts()).prompts.map((p) => p.name);
    expect(prompts).toContain("code-review");
    const res = await c.readResource({ uri: "skill://refactor" });
    expect((res.contents[0] as any).text).toContain("name: refactor");
    const call = await c.callTool({ name: "uuid_generate", arguments: { count: 2 } });
    expect(JSON.parse((call.content as any)[0].text).uuids).toHaveLength(2);
    await c.close();
  });

  it("admin key sees ask_agent", async () => {
    const c = await connect(admin.key);
    expect((await c.listTools()).tools.map((t) => t.name)).toContain("ask_agent");
    await c.close();
  });

  it("rejects unauthenticated", async () => {
    const r = await request(app).post("/mcp").send({ jsonrpc: "2.0", id: 1, method: "tools/list" });
    expect(r.status).toBe(401);
  });
});

describe("A2A endpoint", () => {
  it("serves an agent card", async () => {
    const r = await request(app).get("/.well-known/agent-card.json");
    expect(r.status).toBe(200);
    expect(r.body.skills.map((s: any) => s.id)).toContain("skill:code-review");
  });

  it("runs tools and skills through the official client", async () => {
    const fetchImpl: typeof fetch = (input, init) => {
      const headers = new Headers(init?.headers);
      headers.set("Authorization", `Bearer ${dev.key}`);
      const url = String(input).replace("http://127.0.0.1/", `${base}/`);
      return fetch(url, { ...init, headers });
    };
    const factory = new ClientFactory({ transports: [new JsonRpcTransportFactory({ fetchImpl })], cardResolver: undefined });
    const card = (await request(app).get("/.well-known/agent-card.json")).body;
    const client = await factory.createFromAgentCard({ ...card, supportedInterfaces: [{ ...card.supportedInterfaces[0], url: `${base}/a2a` }] });
    const send = async (text: string) => {
      const r: any = await client.sendMessage({
        message: { messageId: crypto.randomUUID(), role: Role.ROLE_USER, parts: [{ content: { $case: "text", value: text } }] },
      } as any);
      const msg = r.message ?? r;
      return msg.parts.map((p: any) => p.content?.value ?? p.text).filter((v: any) => typeof v === "string").join("\n");
    };
    expect(await send('tool semver_compare {"a":"2.0.0","b":"1.9.9"}')).toContain('"result": 1');
    expect(await send("skill write-tests")).toContain("Arrange / Act / Assert");
    expect(await send("explain monads")).toContain("ai:invoke");
  });

  it("rejects unauthenticated", async () => {
    const r = await request(app).post("/a2a").send({ jsonrpc: "2.0", id: 1, method: "SendMessage", params: {} });
    expect(r.status).toBe(401);
  });
});
