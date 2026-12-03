/** Per-client MCP setup snippets. `{MCP}` = hub MCP URL, `{KEY}` = API key placeholder. */
/** Step prose lives in i18n: `clients.<id>.s<index>`; optional note: `clients.<id>.note`. */
export interface ClientGuide {
  id: string;
  name: string;
  kind: "cliIde" | "desktop" | "cli" | "ide" | "vscodeExt" | "generic";
  steps: { code?: string; lang?: string; title?: string }[];
  note?: boolean;
  docs?: string;
}

export const KEY_PLACEHOLDER = "aah_your_key_here";

export const CLIENTS: ClientGuide[] = [
  {
    id: "claude-code",
    name: "Claude Code",
    kind: "cliIde",
    steps: [
      {
        code: 'claude mcp add --transport http ai-agent-hub {MCP} \\\n  --header "Authorization: Bearer {KEY}"',
        lang: "bash",
      },
      { code: "claude mcp list", lang: "bash" },
    ],
    note: true,
    docs: "https://code.claude.com/docs/en/mcp",
  },
  {
    id: "claude-desktop",
    name: "Claude Desktop",
    kind: "desktop",
    steps: [
      {
        code: `{
  "mcpServers": {
    "ai-agent-hub": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "{MCP}", "--header", "Authorization:\${HUB_AUTH}"],
      "env": { "HUB_AUTH": "Bearer {KEY}" }
    }
  }
}`,
        lang: "json",
        title: "claude_desktop_config.json",
      },
      {},
    ],
  },
  {
    id: "gemini",
    name: "Gemini CLI",
    kind: "cli",
    steps: [
      {
        code: `{
  "mcpServers": {
    "ai-agent-hub": {
      "httpUrl": "{MCP}",
      "headers": { "Authorization": "Bearer {KEY}" }
    }
  }
}`,
        lang: "json",
        title: "~/.gemini/settings.json",
      },
      { code: 'gemini mcp add --transport http ai-agent-hub {MCP} \\\n  --header "Authorization: Bearer {KEY}"', lang: "bash" },
      {},
    ],
  },
  {
    id: "codex",
    name: "OpenAI Codex CLI",
    kind: "cliIde",
    steps: [
      {
        code: `[mcp_servers.ai-agent-hub]
url = "{MCP}"
bearer_token_env_var = "HUB_API_KEY"`,
        lang: "toml",
        title: "~/.codex/config.toml",
      },
      { code: 'export HUB_API_KEY="{KEY}"', lang: "bash" },
    ],
  },
  {
    id: "vscode",
    name: "VS Code · GitHub Copilot",
    kind: "ide",
    steps: [
      {
        code: `{
  "inputs": [
    { "type": "promptString", "id": "hub-key", "description": "ai-agent-hub API key", "password": true }
  ],
  "servers": {
    "ai-agent-hub": {
      "type": "http",
      "url": "{MCP}",
      "headers": { "Authorization": "Bearer \${input:hub-key}" }
    }
  }
}`,
        lang: "json",
        title: ".vscode/mcp.json",
      },
      {},
    ],
  },
  {
    id: "copilot-cli",
    name: "GitHub Copilot CLI",
    kind: "cli",
    steps: [
      {
        code: `{
  "mcpServers": {
    "ai-agent-hub": {
      "type": "http",
      "url": "{MCP}",
      "headers": { "Authorization": "Bearer {KEY}" },
      "tools": ["*"]
    }
  }
}`,
        lang: "json",
        title: "~/.copilot/mcp-config.json",
      },
    ],
  },
  {
    id: "cursor",
    name: "Cursor",
    kind: "ide",
    steps: [
      {
        code: `{
  "mcpServers": {
    "ai-agent-hub": {
      "url": "{MCP}",
      "headers": { "Authorization": "Bearer {KEY}" }
    }
  }
}`,
        lang: "json",
        title: ".cursor/mcp.json",
      },
    ],
  },
  {
    id: "windsurf",
    name: "Windsurf",
    kind: "ide",
    steps: [
      {
        code: `{
  "mcpServers": {
    "ai-agent-hub": {
      "serverUrl": "{MCP}",
      "headers": { "Authorization": "Bearer {KEY}" }
    }
  }
}`,
        lang: "json",
        title: "mcp_config.json",
      },
    ],
  },
  {
    id: "cline",
    name: "Cline / Roo Code",
    kind: "vscodeExt",
    steps: [
      {
        code: `{
  "mcpServers": {
    "ai-agent-hub": {
      "type": "streamableHttp",
      "url": "{MCP}",
      "headers": { "Authorization": "Bearer {KEY}" }
    }
  }
}`,
        lang: "json",
      },
    ],
  },
  {
    id: "generic",
    name: "",
    kind: "generic",
    steps: [
      {
        code: "URL:     {MCP}\nHeader:  Authorization: Bearer {KEY}\n         (or X-API-Key: {KEY})",
        lang: "text",
      },
      {
        code: 'npx -y mcp-remote {MCP} --header "Authorization: Bearer {KEY}"',
        lang: "bash",
      },
      {
        code: "npx @modelcontextprotocol/inspector",
        lang: "bash",
      },
    ],
  },
];

export const fill = (s: string, mcp: string, key: string) => s.replaceAll("{MCP}", mcp).replaceAll("{KEY}", key);
