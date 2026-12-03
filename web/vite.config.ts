import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// In dev, proxy API/MCP/A2A calls to the hub backend (npm run dev at repo root).
const target = process.env.HUB_URL ?? "http://localhost:8787";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": target,
      "/mcp": target,
      "/a2a": target,
      "/.well-known": target,
    },
  },
});
