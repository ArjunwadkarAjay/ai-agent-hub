// Fills __HUB_SERVER_URL__ in deployment/vercel/web/vercel.json and writes the result to stdout's target file.
// Usage: HUB_SERVER_URL=https://my-hub-server.vercel.app node deployment/vercel/render-web-config.mjs <out.json>
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const url = (process.env.HUB_SERVER_URL ?? "").trim().replace(/\/+$/, "");
if (!/^https:\/\/[^\s/]+$/.test(url)) {
  console.error("HUB_SERVER_URL must be the server project's https origin, e.g. https://my-hub-server.vercel.app");
  process.exit(1);
}
const src = path.join(path.dirname(fileURLToPath(import.meta.url)), "web/vercel.json");
const out = process.argv[2];
if (!out) {
  console.error("usage: render-web-config.mjs <output path>");
  process.exit(1);
}
fs.writeFileSync(out, fs.readFileSync(src, "utf8").replaceAll("__HUB_SERVER_URL__", url));
console.log(`[web] rewrites → ${url} (${out})`);
