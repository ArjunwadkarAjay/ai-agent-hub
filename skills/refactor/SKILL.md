---
name: refactor
description: Improve code structure without changing behaviour — extract, rename, simplify, remove duplication — in small safe steps. Use when asked to clean up or restructure code.
tags: [refactoring, maintainability, clean-code]
---

# Refactor

## Rules
- **Behaviour must not change.** Make sure tests cover the code first; add characterization tests if they don't.
- Small steps, each leaving the code compiling and tests green.
- Don't mix refactors with feature changes or bug fixes in the same commit.

## Common moves
- Extract function/module for a block with a clear name and single purpose.
- Rename for intent (types, functions, variables) — update all references.
- Replace duplicated logic with one shared helper (only when the duplicates truly mean the same thing).
- Flatten nesting with guard clauses / early returns.
- Replace flag arguments with separate functions; replace magic values with named constants.
- Delete dead code, unused params and stale comments.

## Steps
1. State the smell and the target shape in one or two sentences.
2. Run tests (baseline).
3. Apply moves one at a time; run tests after each.
4. Review the final diff for accidental behaviour changes (error messages, ordering, defaults, public API).

## Output
A summary of the moves made, the final diff, and confirmation that tests pass.
