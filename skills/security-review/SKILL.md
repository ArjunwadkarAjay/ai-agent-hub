---
name: security-review
description: Review code changes for security vulnerabilities (injection, authz, secrets, crypto, SSRF, deserialization) and suggest fixes. Use before merging security-sensitive changes.
tags: [security, review, owasp]
---

# Security review

## Checklist
- **Injection**: SQL/NoSQL/command/template/LDAP — are inputs parameterised or escaped? Any string-built queries or `exec`/`eval`?
- **AuthN/AuthZ**: every new endpoint/action checks identity *and* permission; no IDOR (object IDs from the client used without an ownership check).
- **Secrets**: no keys/tokens/passwords in code, logs, error messages or client bundles; secrets loaded from env/secret store.
- **Crypto**: no home-made crypto; strong password hashing (argon2/scrypt/bcrypt); constant-time comparisons for tokens; secure randomness.
- **Input handling**: size limits, type validation, path traversal (`..`), unsafe file uploads, open redirects.
- **SSRF**: server-side fetches of user-supplied URLs restricted (allowlist, block private ranges).
- **XSS/CSRF**: output encoding, `dangerouslySetInnerHTML`, cookies `HttpOnly`/`Secure`/`SameSite`, CSRF protection for cookie auth.
- **Deserialization & dependencies**: unsafe parsers, known-vulnerable packages, unpinned versions.
- **Data exposure**: over-broad API responses, PII in logs, verbose errors in production.

## Output
Per finding: `path:line`, severity (critical/high/medium/low), the exploit scenario in one or two sentences, and the fix. Only report issues with a plausible attack path; list "checked, no issues" areas briefly.
