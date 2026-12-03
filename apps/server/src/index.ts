import { createApp, createContext, VERSION } from "./app.js";

const ctx = await createContext();
const app = createApp(ctx);
const { port, host, publicUrl } = ctx.config;

app.listen(port, host, () => {
  console.log(`[hub] ai-agent-hub ${VERSION} listening on http://${host}:${port}`);
  console.log(`[hub]   web  ${publicUrl}/`);
  console.log(`[hub]   mcp  ${publicUrl}/mcp`);
  console.log(`[hub]   a2a  ${publicUrl}/a2a  (card: ${publicUrl}/.well-known/agent-card.json)`);
  console.log(`[hub]   ${ctx.skills.list().length} skills loaded from ${ctx.config.skillsDir}`);
});
