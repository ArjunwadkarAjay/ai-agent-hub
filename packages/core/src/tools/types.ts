import type { z } from "zod";
import type { SkillRegistry } from "../skills/registry.js";

/** Permission scopes understood by the hub. */
export const SCOPES = {
  SKILLS_READ: "skills:read",
  TOOLS_BASIC: "tools:basic",
  A2A_BASIC: "a2a:basic",
  AI_INVOKE: "ai:invoke",
} as const;
export type Scope = (typeof SCOPES)[keyof typeof SCOPES];
export const ALL_SCOPES: Scope[] = Object.values(SCOPES);
/** Scopes every active account gets automatically (no admin approval). */
export const FREE_SCOPES: Scope[] = [SCOPES.SKILLS_READ, SCOPES.TOOLS_BASIC, SCOPES.A2A_BASIC];
/** Scopes that need an admin to approve a request. */
export const APPROVAL_SCOPES: Scope[] = [SCOPES.AI_INVOKE];

export interface ToolContext {
  skills: SkillRegistry;
}

export interface ToolDef<S extends z.ZodObject = z.ZodObject> {
  name: string;
  title: string;
  description: string;
  /** Scope required to list and call this tool. */
  scope: Scope;
  input: S;
  /** Pure, deterministic implementation. Throw to signal an error. */
  run: (args: z.infer<S>, ctx: ToolContext) => unknown | Promise<unknown>;
}

export function defineTool<S extends z.ZodObject>(def: ToolDef<S>): ToolDef<S> {
  return def;
}
