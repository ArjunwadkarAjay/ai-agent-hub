---
name: docs-writer
description: Write or update README, API docs, docstrings and usage guides that match the code. Use when asked to document a project, module, endpoint or function.
tags: [documentation, readme, api-docs]
---

# Docs writer

## Steps
1. **Read the code first** — public entry points, config/env vars, CLI flags, endpoints. Docs must match what the code actually does.
2. **Know the reader** — user (how to install/use), integrator (API contract), or contributor (architecture, dev setup).
3. **Structure (README)**: one-line what/why → quickstart (copy-pasteable) → configuration table → usage examples → troubleshooting → contributing/license.
4. **Examples are tested** — every command and snippet should run as written. Use realistic values, not `foo`.
5. **API reference**: for each function/endpoint give purpose, parameters (type, required, default), return/response, errors, and one example.
6. **Docstrings**: describe behaviour and contracts (what, not how); follow the language convention (TSDoc, Google/NumPy style, GoDoc).
7. Keep it short. Prefer tables and lists over prose; link instead of duplicating.

## Output
The new/updated docs and a note of anything in the code that looked inconsistent while documenting.
