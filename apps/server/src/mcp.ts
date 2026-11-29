import type { Request, Response } from "express";
import { McpServer, ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";
import { PROVIDERS, SCOPES, toolsForScopes } from "@hub/core";
import type { HubContext } from "./context.js";
import type { Principal } from "./auth/principal.js";

const text = (value: unknown) => ({
  content: [{ type: "text" as const, text: typeof value === "string" ? value : JSON.stringify(value, null, 2) }],
});

/** Build an MCP server exposing only what the caller's scopes allow. */
export function buildMcpServer(ctx: HubContext, principal: Principal, version: string): McpServer {
  const server = new McpServer(
    { name: "ai-agent-hub", version },
    {
      instructions:
        "ai-agent-hub: reusable coding skills and deterministic dev tools. Call list_skills / get_skill to load a skill's " +
        "instructions, then follow them. Skills are also available as prompts and as skill://{name} resources.",
    },
  );
  const { store, skills } = ctx;
  const usage = (action: string, ok = true) =>
    store.recordUsage({ userId: principal.user.id, keyId: principal.key?.id, channel: "mcp", action, ok });

  for (const tool of toolsForScopes(principal.scopes)) {
    server.registerTool(
      tool.name,
      { title: tool.title, description: tool.description, inputSchema: tool.input.shape, annotations: { readOnlyHint: true, openWorldHint: false } },
      async (args: unknown) => {
        try {
          const result = await tool.run(args as never, { skills });
          usage(tool.name);
          return text(result);
        } catch (e) {
          usage(tool.name, false);
          return { ...text(`Error: ${(e as Error).message}`), isError: true };
        }
      },
    );
  }

  if (principal.scopes.includes(SCOPES.AI_INVOKE)) {
    server.registerTool(
      "ask_agent",
      {
        title: "Ask agent (AI)",
        description:
          "Ask the hub's AI agent a coding question. Optionally apply a hub skill (e.g. code-review) to the prompt. " +
          "Uses your own model key if configured, otherwise hub AI credits.",
        inputSchema: {
          prompt: z.string().describe("The question or task, including any code/diff needed"),
          skill: z.string().optional().describe("Optional skill name to apply"),
          provider: z.enum(PROVIDERS).optional(),
          model: z.string().optional(),
        },
        annotations: { readOnlyHint: true, openWorldHint: true },
      },
      async (args) => {
        try {
          const r = await ctx.ai.ask(principal, args, "mcp");
          return text(r.text);
        } catch (e) {
          return { ...text(`Error: ${(e as Error).message}`), isError: true };
        }
      },
    );
  }

  if (principal.scopes.includes(SCOPES.SKILLS_READ)) {
    for (const s of skills.list()) {
      server.registerPrompt(
        s.name,
        { title: s.name, description: s.description, argsSchema: { task: z.string().optional().describe("What to apply the skill to") } },
        ({ task }) => {
          usage(`prompt:${s.name}`);
          const body = skills.get(s.name)?.body ?? "";
          return {
            messages: [{ role: "user", content: { type: "text", text: task ? `${body}\n\n---\n\nTask: ${task}` : body } }],
          };
        },
      );
    }
    server.registerResource(
      "skill",
      new ResourceTemplate("skill://{name}", {
        list: () => ({
          resources: skills.list().map((s) => ({ uri: `skill://${s.name}`, name: s.name, description: s.description, mimeType: "text/markdown" })),
        }),
      }),
      { title: "Hub skill", description: "SKILL.md of a hub skill", mimeType: "text/markdown" },
      (uri, { name }) => {
        const s = skills.get(String(name));
        if (!s) throw new Error(`Unknown skill ${name}`);
        usage(`resource:${s.name}`);
        return { contents: [{ uri: uri.href, mimeType: "text/markdown", text: s.raw }] };
      },
    );
  }

  return server;
}

/** Stateless Streamable HTTP handler: a fresh server+transport per request. */
export function mcpHandler(ctx: HubContext, version: string) {
  return async (req: Request, res: Response) => {
    if (req.method !== "POST") {
      res.status(405).set("Allow", "POST").json({ jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed (stateless server: use POST)" }, id: null });
      return;
    }
    const server = buildMcpServer(ctx, req.principal!, version);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on("close", () => {
      void transport.close();
      void server.close();
    });
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (e) {
      console.error("[mcp]", e);
      if (!res.headersSent) res.status(500).json({ jsonrpc: "2.0", error: { code: -32603, message: "Internal server error" }, id: null });
    }
  };
}
