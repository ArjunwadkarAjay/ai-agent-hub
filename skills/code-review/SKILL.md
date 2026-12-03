---
name: code-review
description: Review a diff or set of files for correctness bugs, risky changes, and maintainability issues. Use when asked to review a PR, a diff, or recent changes.
tags: [review, quality, pr]
---

# Code review

## Goal
Find real problems a careful senior engineer would block a merge on, ranked by severity. Avoid style nitpicks unless they hide a bug.

## Steps
1. **Scope** — Identify what changed (diff, PR, or named files). Read surrounding code for each hunk, not just the hunk itself.
2. **Understand intent** — Summarise in one sentence what the change is trying to do. If unclear, say so.
3. **Check correctness** for each change:
   - Logic errors, off-by-one, wrong conditions, inverted checks.
   - Null/undefined/empty handling, error paths, exceptions swallowed.
   - Concurrency: races, missing awaits, shared mutable state.
   - API contract changes: callers not updated, breaking signatures, serialization changes.
   - Resource handling: leaks, unclosed handles, unbounded growth.
4. **Check security** — input validation, injection, authz checks, secrets in code/logs.
5. **Check tests** — Are the new behaviours tested? Would the tests fail if the change were wrong?
6. **Verify** each finding by tracing a concrete input that triggers it. Drop findings you cannot justify.

## Output format
For each finding:
- `path:line` — **severity** (blocker / major / minor) — one-line summary
- Why it is wrong, with the concrete failing scenario.
- Suggested fix (code if short).

End with: overall verdict (approve / approve with nits / request changes) and anything you could not verify.
