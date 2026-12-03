// Builds the hub server as a single Vercel Node.js function using the Build Output API v3:
//   .vercel/output/config.json
//   .vercel/output/functions/index.func/{index.mjs, .vc-config.json, skills/}
// Run from the repo root after `npm ci` (CI does this; `vercel build` runs it via server/vercel.json).
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const out = path.join(root, ".vercel/output");
const func = path.join(out, "functions/index.func");

// @hub/core is consumed from its dist build.
execSync("npm run build -w @hub/core", { cwd: root, stdio: "inherit" });

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(func, { recursive: true });

await build({
  entryPoints: [path.join(root, "apps/server/src/vercel.ts")],
  outfile: path.join(func, "index.mjs"),
  bundle: true,
  platform: "node",
  target: "node22",
  format: "esm",
  sourcemap: "linked",
  // better-sqlite3 is native and only used without DATABASE_URL; pg-native is an optional pg add-on.
  external: ["better-sqlite3", "pg-native"],
  // Some bundled dependencies are CommonJS and expect require/__dirname.
  banner: {
    js: [
      'import { createRequire as __hubCreateRequire } from "node:module";',
      'import { fileURLToPath as __hubFileURLToPath } from "node:url";',
      'import { dirname as __hubDirname } from "node:path";',
      "const require = __hubCreateRequire(import.meta.url);",
      "const __filename = __hubFileURLToPath(import.meta.url);",
      "const __dirname = __hubDirname(__filename);",
    ].join("\n"),
  },
  logLevel: "info",
});

fs.cpSync(path.join(root, "skills"), path.join(func, "skills"), { recursive: true });

fs.writeFileSync(
  path.join(func, ".vc-config.json"),
  JSON.stringify(
    {
      runtime: "nodejs22.x",
      handler: "index.mjs",
      launcherType: "Nodejs",
      // Express parses bodies itself; Vercel's request helpers would consume the stream first.
      shouldAddHelpers: false,
      supportsResponseStreaming: true,
      maxDuration: 60,
    },
    null,
    2,
  ),
);

fs.writeFileSync(
  path.join(out, "config.json"),
  JSON.stringify({ version: 3, routes: [{ src: "/(.*)", dest: "/index" }] }, null, 2),
);

console.log(`[build] wrote ${path.relative(root, out)}`);
