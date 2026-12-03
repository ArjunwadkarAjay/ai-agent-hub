import { DEFAULT_MODELS, getProvider, PROVIDERS, SCOPES, type CompletionResult, type ProviderName } from "@hub/core";
import type { SkillRegistry } from "@hub/core";
import type { Principal } from "./auth/principal.js";
import { HttpError, type HubStore } from "./store.js";

export const HUB_OWNER = "hub";

const BASE_SYSTEM =
  "You are the ai-agent-hub coding assistant. Be concise and precise. Prefer concrete code and commands. " +
  "If you are unsure, say so instead of guessing.";

export interface AskInput {
  prompt: string;
  skill?: string;
  provider?: ProviderName;
  model?: string;
}

/** Resolves which model credentials a principal may use and runs the completion. */
export class AiService {
  constructor(
    private readonly store: HubStore,
    private readonly skills: SkillRegistry,
  ) {}

  /** Which providers are available to this user, and from where. */
  async availability(userId: string) {
    const user = (await this.store.getUser(userId));
    const byok = (await this.store.listProviderKeys(userId)).map((p) => p.provider);
    const hub = (await this.store.listProviderKeys(HUB_OWNER)).map((p) => p.provider);
    return { byok, hub, credits: user?.aiCredits ?? 0, hasScope: Boolean(user?.scopes.includes(SCOPES.AI_INVOKE)) };
  }

  async ask(principal: Principal, input: AskInput, channel: "mcp" | "a2a" | "rest"): Promise<CompletionResult & { keySource: "byok" | "hub" }> {
    if (!principal.scopes.includes(SCOPES.AI_INVOKE)) {
      throw new HttpError(403, "AI access requires the ai:invoke scope. Request it from your dashboard (admin approval).", "forbidden");
    }
    const userId = principal.user.id;
    const order: ProviderName[] = input.provider ? [input.provider] : [...PROVIDERS];

    let system = BASE_SYSTEM;
    if (input.skill) {
      const s = this.skills.get(input.skill);
      if (!s) throw new HttpError(404, `Unknown skill ${input.skill}`);
      system += `\n\nFollow this skill:\n\n${s.body}`;
    }

    // 1) Bring-your-own key — no credits consumed.
    for (const p of order) {
      const creds = (await this.store.getProviderSecret(userId, p));
      if (creds) return this.run(principal, p, creds, input, system, "byok", channel);
    }
    // 2) Hub-funded key — consumes one credit per request.
    for (const p of order) {
      const creds = (await this.store.getProviderSecret(HUB_OWNER, p));
      if (!creds) continue;
      if (!(await this.store.consumeCredit(userId))) {
        throw new HttpError(402, "No AI credits left. Add your own model key or request credits from your dashboard.", "no_credits");
      }
      try {
        return await this.run(principal, p, creds, input, system, "hub", channel);
      } catch (e) {
        (await this.store.refundCredit(userId));
        throw e;
      }
    }
    throw new HttpError(
      402,
      "No model key available. Add your own provider key in the dashboard, or ask an admin for hub AI credits.",
      "no_model_key",
    );
  }

  private async run(
    principal: Principal,
    provider: ProviderName,
    creds: { apiKey: string; baseUrl?: string; model?: string },
    input: AskInput,
    system: string,
    keySource: "byok" | "hub",
    channel: "mcp" | "a2a" | "rest",
  ) {
    const base = { userId: principal.user.id, keyId: principal.key?.id, channel, action: "ai", provider, keySource } as const;
    try {
      const result = await getProvider(provider).complete(
        { system, prompt: input.prompt, model: input.model ?? creds.model ?? DEFAULT_MODELS[provider] },
        { provider, ...creds },
      );
      this.store.logUsage({
        ...base,
        inputTokens: result.usage.inputTokens,
        outputTokens: result.usage.outputTokens,
        credits: keySource === "hub" ? 1 : 0,
      });
      return { ...result, keySource };
    } catch (e) {
      this.store.logUsage({ ...base, ok: false });
      throw new HttpError(502, `Model provider error (${provider}): ${(e as Error).message}`, "provider_error");
    }
  }
}
