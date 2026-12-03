# Extending the hub

## Add a skill

Create `skills/<name>/SKILL.md`:

```markdown
---
name: my-skill
description: What it does and when an agent should use it.
tags: [example]
---

# My skill
...
```

Extra files in the folder are listed in `get_skill` output. Restart the server to reload.

## Add a deterministic tool

1. Add a `defineTool({...})` in `packages/core/src/tools/` with a zod `input` schema, a `scope`, and a pure `run`.
2. Register it in `builtinTools` in `packages/core/src/tools/index.ts`.
3. Add a test in `packages/core/test/tools.test.ts`.

It is automatically exposed over MCP, REST (`POST /api/tools/<name>`) and A2A (`tool <name> {json}`).

## Add a scope

Add it to `SCOPES` in `packages/core/src/tools/types.ts`, and to `FREE_SCOPES` or `APPROVAL_SCOPES`. Update the web `SCOPE_INFO` map.

## Add an LLM provider

Implement `LLMProvider` in `packages/core/src/llm/`, add the name to `PROVIDERS` and register it in `llm/index.ts`. Add the name to the `provider_keys` CHECK constraint with a new migration.
