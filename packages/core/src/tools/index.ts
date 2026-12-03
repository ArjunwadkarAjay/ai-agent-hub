import { z } from "zod";
import type { Scope, ToolContext, ToolDef } from "./types.js";
import { listSkills, getSkill, searchSkills } from "./skills.js";
import { regexTest, jsonValidateFormat, encodeDecode, hash, uuidGenerate, jwtDecode, diffText } from "./text.js";
import { semverCompare, conventionalCommitLint } from "./dev.js";

export * from "./types.js";
export { parseSemver, compareSemver } from "./dev.js";

/** All built-in, deterministic (non-AI) tools. */
export const builtinTools: ToolDef[] = [
  listSkills,
  getSkill,
  searchSkills,
  regexTest,
  jsonValidateFormat,
  encodeDecode,
  hash,
  uuidGenerate,
  jwtDecode,
  semverCompare,
  conventionalCommitLint,
  diffText,
] as unknown as ToolDef[];

export function findTool(name: string): ToolDef | undefined {
  return builtinTools.find((t) => t.name === name);
}

export function toolsForScopes(scopes: readonly string[]): ToolDef[] {
  return builtinTools.filter((t) => scopes.includes(t.scope));
}

/** JSON-schema description of a tool (for REST catalogs / A2A). */
export function describeTool(t: ToolDef) {
  return { name: t.name, title: t.title, description: t.description, scope: t.scope, inputSchema: z.toJSONSchema(t.input) };
}

/** Validate args with the tool's zod schema and run it. */
export async function runTool(name: string, args: unknown, ctx: ToolContext, scopes?: readonly Scope[] | readonly string[]) {
  const tool = findTool(name);
  if (!tool) throw new ToolError("not_found", `Unknown tool "${name}"`);
  if (scopes && !scopes.includes(tool.scope)) throw new ToolError("forbidden", `Tool "${name}" requires scope ${tool.scope}`);
  const parsed = tool.input.safeParse(args ?? {});
  if (!parsed.success) throw new ToolError("invalid_args", z.prettifyError(parsed.error));
  return tool.run(parsed.data, ctx);
}

export class ToolError extends Error {
  constructor(
    public readonly code: "not_found" | "forbidden" | "invalid_args",
    message: string,
  ) {
    super(message);
  }
}
