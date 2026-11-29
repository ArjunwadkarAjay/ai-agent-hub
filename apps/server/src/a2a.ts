import crypto from "node:crypto";
import type { Request } from "express";
import { AGENT_CARD_PATH, Role, type AgentCard, type Message, type Part } from "@a2a-js/sdk";
import {
  AgentEvent,
  DefaultRequestHandler,
  InMemoryTaskStore,
  type AgentExecutor,
  type ExecutionEventBus,
  type RequestContext,
  type User,
} from "@a2a-js/sdk/server";
import { agentCardHandler, jsonRpcHandler } from "@a2a-js/sdk/server/express";
import { builtinTools, runTool, SCOPES } from "@hub/core";
import type { HubContext } from "./context.js";
import type { Principal } from "./auth/principal.js";

export { AGENT_CARD_PATH };

/** A2A user carrying the hub principal resolved from the API key. */
class HubUser implements User {
  constructor(readonly principal: Principal) {}
  get isAuthenticated() {
    return true;
  }
  get userName() {
    return this.principal.user.id;
  }
}

export function buildAgentCard(ctx: HubContext, version: string): AgentCard {
  const bearer = { schemes: { bearer: { list: [] } } };
  return {
    name: "ai-agent-hub",
    description:
      "Self-hosted coding agent hub. Send `help`, `skills`, `skill <name>`, `tools`, or `tool <name> {json}` for free deterministic features; " +
      "any other text goes to the AI agent (requires ai:invoke).",
    supportedInterfaces: [
      { url: `${ctx.config.publicUrl}/a2a`, protocolBinding: "JSONRPC", tenant: "", protocolVersion: "1.0" },
      // v0.3 peers are served by the SDK's legacy compatibility layer on the same endpoint.
      { url: `${ctx.config.publicUrl}/a2a`, protocolBinding: "JSONRPC", tenant: "", protocolVersion: "0.3" },
    ],
    provider: { organization: "ai-agent-hub", url: ctx.config.publicUrl },
    version,
    documentationUrl: `${ctx.config.publicUrl}/docs/a2a`,
    capabilities: { streaming: true, pushNotifications: false, extensions: [] },
    securitySchemes: {
      bearer: {
        scheme: {
          $case: "httpAuthSecurityScheme",
          value: { description: "Hub API key (aah_...) from your dashboard", scheme: "Bearer", bearerFormat: "aah_<key>" },
        },
      },
    },
    securityRequirements: [bearer],
    defaultInputModes: ["text/plain", "application/json"],
    defaultOutputModes: ["text/plain", "application/json"],
    skills: [
      ...ctx.skills.list().map((s) => ({
        id: `skill:${s.name}`,
        name: s.name,
        description: s.description,
        tags: ["skill", ...s.tags],
        examples: [`skill ${s.name}`],
        inputModes: ["text/plain"],
        outputModes: ["text/plain"],
        securityRequirements: [],
      })),
      {
        id: "tools",
        name: "Deterministic dev tools",
        description: `Run built-in non-AI tools: ${builtinTools.map((t) => t.name).join(", ")}.`,
        tags: ["tools"],
        examples: ['tool uuid_generate {"count": 2}', 'tool semver_compare {"a":"1.2.0","b":"1.10.0"}'],
        inputModes: ["text/plain", "application/json"],
        outputModes: ["application/json"],
        securityRequirements: [],
      },
      {
        id: "assistant",
        name: "AI coding assistant",
        description: "Free-text coding help backed by an LLM (your own key or hub credits). Requires the ai:invoke scope.",
        tags: ["ai", "assistant"],
        examples: ["Explain this stack trace: ...", "skill:code-review Review this diff: ..."],
        inputModes: ["text/plain"],
        outputModes: ["text/plain"],
        securityRequirements: [],
      },
    ],
    signatures: [],
  } as AgentCard;
}

const HELP = [
  "ai-agent-hub A2A commands:",
  "  help                     — this message",
  "  skills                   — list skills",
  "  skill <name>             — get a skill's instructions",
  "  tools                    — list deterministic tools",
  "  tool <name> {json args}  — run a tool (or send a data part {tool, args})",
  "  skill:<name> <text>      — (AI) apply a skill to your text",
  "  <anything else>          — (AI) ask the coding assistant",
].join("\n");

function textPart(t: string): Part {
  return { content: { $case: "text", value: t }, metadata: undefined, filename: "", mediaType: "text/plain" };
}
function dataPart(d: unknown): Part {
  return { content: { $case: "data", value: d }, metadata: undefined, filename: "", mediaType: "application/json" };
}

/** Basic, rule-based executor. Free features are deterministic; free text routes to the LLM when allowed. */
export class HubAgentExecutor implements AgentExecutor {
  constructor(private readonly ctx: HubContext) {}

  async execute(rc: RequestContext, bus: ExecutionEventBus): Promise<void> {
    const principal = (rc.context.user as HubUser | undefined)?.principal;
    const reply = (parts: Part[]) => {
      const msg: Message = {
        messageId: crypto.randomUUID(),
        contextId: rc.contextId,
        taskId: "",
        role: Role.ROLE_AGENT,
        parts,
        metadata: undefined,
        extensions: [],
        referenceTaskIds: [],
      };
      bus.publish(AgentEvent.message(msg));
      bus.finished();
    };
    if (!principal) return reply([textPart("Unauthenticated. Send Authorization: Bearer <hub API key>.")]);

    const { skills, store } = this.ctx;
    const usage = (action: string, ok = true) => store.recordUsage({ userId: principal.user.id, keyId: principal.key?.id, channel: "a2a", action, ok });

    const parts = rc.userMessage.parts ?? [];
    const textIn = parts
      .map((p) => (p.content?.$case === "text" ? p.content.value : ""))
      .join("\n")
      .trim();
    const data = parts.find((p) => p.content?.$case === "data")?.content?.value as { tool?: string; args?: unknown } | undefined;

    try {
      // Structured tool call via data part.
      if (data?.tool) {
        const result = await runTool(data.tool, data.args ?? {}, { skills }, principal.scopes);
        usage(data.tool);
        return reply([dataPart({ tool: data.tool, result })]);
      }

      const [cmd, ...rest] = textIn.split(/\s+/);
      const arg = textIn.slice(cmd?.length ?? 0).trim();
      switch ((cmd ?? "").toLowerCase()) {
        case "":
        case "help":
        case "/help":
          return reply([textPart(HELP)]);
        case "skills":
          need(principal, SCOPES.SKILLS_READ);
          usage("skills");
          return reply([textPart(skills.list().map((s) => `- ${s.name}: ${s.description}`).join("\n")), dataPart(skills.list())]);
        case "skill": {
          need(principal, SCOPES.SKILLS_READ);
          const s = skills.get(rest[0] ?? "");
          if (!s) return reply([textPart(`Unknown skill "${rest[0] ?? ""}". Send "skills" to list them.`)]);
          usage(`skill:${s.name}`);
          return reply([textPart(s.body)]);
        }
        case "tools":
          need(principal, SCOPES.TOOLS_BASIC);
          return reply([textPart(builtinTools.map((t) => `- ${t.name}: ${t.description}`).join("\n"))]);
        case "tool": {
          const name = rest[0] ?? "";
          const json = arg.slice(name.length).trim();
          const args = json ? JSON.parse(json) : {};
          const result = await runTool(name, args, { skills }, principal.scopes);
          usage(name);
          return reply([textPart(JSON.stringify(result, null, 2)), dataPart({ tool: name, result })]);
        }
      }

      // Free text -> AI (requires ai:invoke).
      if (!principal.scopes.includes(SCOPES.AI_INVOKE)) {
        return reply([
          textPart(
            "Free-text AI requests need the ai:invoke scope (admin approval). Request it from your hub dashboard.\n\n" + HELP,
          ),
        ]);
      }
      const m = /^skill:([\w-]+)\s+([\s\S]+)$/.exec(textIn);
      const r = await this.ctx.ai.ask(principal, m ? { skill: m[1], prompt: m[2] } : { prompt: textIn }, "a2a");
      return reply([textPart(r.text)]);
    } catch (e) {
      return reply([textPart(`Error: ${(e as Error).message}`)]);
    }
  }

  async cancelTask(): Promise<void> {}
}

function need(p: Principal, scope: string) {
  if (!p.scopes.includes(scope as never)) throw new Error(`Missing scope ${scope}`);
}

export function a2aHandlers(ctx: HubContext, version: string) {
  const card = buildAgentCard(ctx, version);
  const requestHandler = new DefaultRequestHandler(card, new InMemoryTaskStore(), new HubAgentExecutor(ctx));
  const userBuilder = async (req: Request) => {
    if (!req.principal) throw new Error("unauthenticated");
    return new HubUser(req.principal);
  };
  return {
    card: agentCardHandler({ agentCardProvider: async () => card, legacyCompat: { enabled: true } }),
    jsonRpc: jsonRpcHandler({ requestHandler, userBuilder, legacyCompat: { enabled: true } }),
  };
}
