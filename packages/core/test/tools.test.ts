import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { SkillRegistry, runTool, toolsForScopes, FREE_SCOPES, ToolError, builtinTools, describeTool } from "../src/index.js";

const skillsDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../skills");
const ctx = { skills: new SkillRegistry(skillsDir) };
const run = (name: string, args: unknown) => runTool(name, args, ctx) as Promise<any>;

describe("skill registry", () => {
  it("loads repo skills with frontmatter", () => {
    const names = ctx.skills.list().map((s) => s.name);
    expect(names).toContain("code-review");
    expect(names).toContain("commit-message");
    const s = ctx.skills.get("code-review")!;
    expect(s.description.length).toBeGreaterThan(10);
    expect(s.body).not.toContain("---\nname:");
  });
  it("searches by keyword", () => {
    expect(ctx.skills.search("unit tests")[0]?.name).toBe("write-tests");
  });
});

describe("tools", () => {
  it("every tool has a JSON schema", () => {
    for (const t of builtinTools) expect(describeTool(t).inputSchema).toHaveProperty("type", "object");
  });
  it("regex_test returns matches and groups", async () => {
    const r = await run("regex_test", { pattern: "(\\d+)-(\\d+)", text: "a 1-2 b 30-40" });
    expect(r.count).toBe(2);
    expect(r.matches[1].groups).toEqual(["30", "40"]);
  });
  it("json_validate_format formats and reports errors", async () => {
    expect((await run("json_validate_format", { text: '{"b":1,"a":2}', sortKeys: true, indent: 0 })).formatted).toBe('{"a":2,"b":1}');
    expect((await run("json_validate_format", { text: "{bad" })).valid).toBe(false);
  });
  it("encode_decode round-trips", async () => {
    const enc = await run("encode_decode", { text: "héllo?", format: "base64", direction: "encode" });
    expect((await run("encode_decode", { text: enc.result, format: "base64", direction: "decode" })).result).toBe("héllo?");
    expect((await run("encode_decode", { text: "a b&c", format: "url", direction: "encode" })).result).toBe("a%20b%26c");
  });
  it("hash computes sha256 and hmac", async () => {
    expect((await run("hash", { text: "abc" })).digest).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect((await run("hash", { text: "abc", hmacKey: "k" })).hmac).toBe(true);
  });
  it("uuid_generate", async () => {
    const r = await run("uuid_generate", { count: 3 });
    expect(r.uuids).toHaveLength(3);
  });
  it("jwt_decode decodes without verifying", async () => {
    const b = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const token = `${b({ alg: "HS256" })}.${b({ sub: "1", exp: 1 })}.sig`;
    const r = await run("jwt_decode", { token });
    expect(r.payload.sub).toBe("1");
    expect(r.expired).toBe(true);
  });
  it("semver_compare handles prerelease ordering", async () => {
    expect((await run("semver_compare", { a: "1.2.0", b: "1.10.0" })).result).toBe(-1);
    expect((await run("semver_compare", { a: "1.0.0-alpha", b: "1.0.0" })).result).toBe(-1);
    expect((await run("semver_compare", { a: "1.0.0-rc.10", b: "1.0.0-rc.2" })).result).toBe(1);
  });
  it("conventional_commit_lint", async () => {
    expect((await run("conventional_commit_lint", { message: "feat(api)!: add keys" })).parsed.breaking).toBe(true);
    const bad = await run("conventional_commit_lint", { message: "Added stuff" });
    expect(bad.valid).toBe(false);
  });
  it("diff_text", async () => {
    const r = await run("diff_text", { before: "a\nb\n", after: "a\nc\n" });
    expect(r.diff).toContain("-b");
    expect(r.diff).toContain("+c");
  });
  it("validates args and scopes", async () => {
    await expect(run("uuid_generate", { count: 0 })).rejects.toBeInstanceOf(ToolError);
    await expect(runTool("hash", { text: "x" }, ctx, ["skills:read"])).rejects.toThrow(/requires scope/);
    expect(toolsForScopes(FREE_SCOPES).length).toBe(builtinTools.length);
  });
});
