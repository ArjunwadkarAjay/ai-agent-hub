/**
 * Vercel function entry. One Express app per function instance, created lazily so a cold start
 * runs migrations once and warm invocations reuse the DB pool.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { IncomingMessage, ServerResponse } from "node:http";

const here = path.dirname(fileURLToPath(import.meta.url));
// The build ships skills/ next to the bundle; the site is served as static output by the
// platform, so the function only handles API/MCP/A2A and must not serve the web dist itself.
process.env.SKILLS_DIR ??= path.join(here, "skills");
process.env.WEB_DIST ??= path.join(here, "no-web-dist");

type Handler = (req: IncomingMessage, res: ServerResponse) => void;
let appPromise: Promise<Handler> | undefined;

async function getApp(): Promise<Handler> {
  const { createApp, createContext } = await import("./app.js");
  return createApp(await createContext()) as unknown as Handler;
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  appPromise ??= getApp().catch((e) => {
    appPromise = undefined; // retry on the next request (e.g. database briefly unreachable)
    throw e;
  });
  try {
    (await appPromise)(req, res);
  } catch (e) {
    console.error("[hub] startup failed:", e);
    res.statusCode = 503;
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ error: { code: "startup_failed", message: "Hub is starting or misconfigured; check server logs." } }));
  }
}
