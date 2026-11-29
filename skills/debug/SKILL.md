---
name: debug
description: Systematically find the root cause of a bug, failing test, or error message and propose a minimal fix. Use when something is broken or behaving unexpectedly.
tags: [debugging, errors, root-cause]
---

# Debug

## Steps
1. **Reproduce** — get the exact command, input, and full error/stack trace. If you cannot reproduce, gather logs and environment details first.
2. **Read the error literally** — the file, line, and message usually point near the cause. Follow the stack to the first frame in project code.
3. **Form hypotheses** — list 2–3 plausible causes ranked by likelihood. Prefer the simplest explanation consistent with all evidence.
4. **Test one hypothesis at a time** — add a targeted log/assert, or write a minimal failing test. Change one thing per experiment.
5. **Find the root cause**, not the symptom: ask "why" until you reach the incorrect assumption or code.
6. **Fix minimally** and add a regression test that fails before and passes after.
7. **Check blast radius** — search for the same pattern elsewhere (`grep`), and run the related test suite.

## Output
- Root cause (1–3 sentences) with evidence.
- The fix (diff) and the regression test.
- Anything still uncertain.
