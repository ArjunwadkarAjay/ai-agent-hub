# @hub/sdk (WIP)

Thin TypeScript client for ai-agent-hub.

```ts
import { HubClient } from "@hub/sdk";
const hub = new HubClient({ baseUrl: "http://localhost:8787", apiKey: process.env.HUB_API_KEY! });
await hub.listSkills();
await hub.callTool("semver_compare", { a: "1.2.0", b: "1.10.0" });
await hub.sendA2A("skill code-review");
```

Planned: published npm package, Python SDK, typed tool bindings generated from `/api/tools`, streaming A2A.
