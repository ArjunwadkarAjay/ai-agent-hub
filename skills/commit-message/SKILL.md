---
name: commit-message
description: Write a clear Conventional Commits message for staged changes. Use when asked to commit, or to draft a commit/PR title.
tags: [git, commits, conventional-commits]
---

# Commit message

## Steps
1. Inspect the staged diff (`git diff --staged`) and recent history (`git log --oneline -10`) to match the repo's style.
2. Pick the type: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`.
3. Pick an optional scope — the package, module or area touched (e.g. `auth`, `api`).
4. Write the header: `type(scope): imperative summary` — lowercase, no trailing period, ≤ 72 chars.
5. Body (optional, wrap at 72): **why** the change was made and anything non-obvious. Not a file list.
6. Footer: `BREAKING CHANGE: …` if behaviour changes incompatibly (also add `!` after type/scope); issue refs like `Closes #123`.
7. Validate with the hub tool `conventional_commit_lint` if available.

## Example
```
fix(auth): reject expired API keys before scope check

Expired keys were accepted when the scope list was empty, because the
expiry check ran after the early return.

Closes #42
```
