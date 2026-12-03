# Roadmap

- **SDKs**: publish `@hub/sdk` (TypeScript) and a Python SDK; generate typed tool bindings from `/api/tools`.
- **A2A**: persistent task store (SQLite via `@a2a-js/sdk/server/database`), streaming AI replies, push notifications, outward A2A calls to other agents.
- **MCP**: OAuth 2.1 authorization for clients that only support OAuth (e.g. Claude Desktop connectors), AI-backed tools, per-tool rate limits.
- **AI**: agent loop with tool use over hub tools, per-provider model allowlists, token-based credit pricing.
- **Admin**: email notifications for pending requests, audit log, org/team keys.
- **Skills**: hot reload, upload/versioning from the UI, per-skill permissions.
