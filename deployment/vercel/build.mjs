// Builds the hub as ONE Vercel project using the Build Output API v3:
//   .vercel/output/static/               the web app (Vite)
//   .vercel/output/functions/api.func/   the server (Express: REST /api, MCP /mcp, A2A /a2a)
//   .vercel/output/config.json           routing: API paths -> the function, everything else -> static
// Run from the repo root after `npm ci` (CI does this; `vercel build` runs it via vercel.json).
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const out = path.join(root, ".vercel/output");
const func = path.join(out, "functions/api.func");

// @hub/core is consumed from its dist build; the web app is a plain static build.
execSync("npm run build -w @hub/core", { cwd: root, stdio: "inherit" });
execSync("npm run build -w @hub/web", { cwd: root, stdio: "inherit" });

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

// Skills ship inside the function; vercel.ts points SKILLS_DIR at this folder.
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

// The site.
fs.cpSync(path.join(root, "apps/web/dist"), path.join(out, "static"), { recursive: true });

// Routing. For a regular serverless function the platform passes the ORIGINAL
// request path (dest only selects the function), so Express sees /api, /mcp, …
fs.writeFileSync(
  path.join(out, "config.json"),
  JSON.stringify(
    {
      version: 3,
      routes: [
        // Response headers (applied to every response; continue so routing proceeds).
        {
          src: "^/assets/(.*)$",
          headers: { "cache-control": "public, max-age=31536000, immutable" },
          continue: true,
        },
        {
          src: "^/(.*)$",
          headers: {
            "x-content-type-options": "nosniff",
            "referrer-policy": "strict-origin-when-cross-origin",
            "x-frame-options": "DENY",
          },
          continue: true,
        },
        // API / MCP / A2A / agent card -> the function.
        { src: "^/api(/.*)?$", dest: "/api" },
        { src: "^/mcp$", dest: "/api" },
        { src: "^/a2a(/.*)?$", dest: "/api" },
        { src: "^/\\.well-known(/.*)?$", dest: "/api" },
        // Everything else: static files first, then SPA fallback.
        { handle: "filesystem" },
        { src: "^/(.*)$", dest: "/index.html" },
      ],
    },
    null,
    2,
  ),
);

console.log(`[build] wrote ${path.relative(root, out)} (static site + api function)`);
