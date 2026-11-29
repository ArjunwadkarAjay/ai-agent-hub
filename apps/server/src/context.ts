import type { SkillRegistry } from "@hub/core";
import type { HubConfig } from "./config.js";
import type { HubStore } from "./store.js";
import type { Sessions } from "./auth/principal.js";
import type { AiService } from "./ai.js";

export interface HubContext {
  config: HubConfig;
  store: HubStore;
  skills: SkillRegistry;
  sessions: Sessions;
  ai: AiService;
}
