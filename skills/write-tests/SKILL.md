---
name: write-tests
description: Write focused, deterministic unit/integration tests for existing code using the project's test framework. Use when asked to add tests or increase coverage.
tags: [testing, unit-tests, tdd]
---

# Write tests

## Steps
1. **Detect the framework** from config/package files (vitest, jest, pytest, go test, JUnit, …) and copy the style of existing tests (file location, naming, helpers, fixtures).
2. **List behaviours** of the unit under test: happy path, edge cases (empty, zero, max, unicode), error paths, and boundary conditions. Prioritise behaviour that callers depend on.
3. **One behaviour per test**, named for what it proves: `returns 404 when user is missing`.
4. **Arrange / Act / Assert**. Keep setup minimal; prefer real objects over mocks; mock only I/O boundaries (network, clock, randomness, filesystem when needed).
5. **Deterministic**: freeze time, seed randomness, no sleeps, no order dependence, no real network.
6. **Assert precisely** — exact values and error types, not just "truthy".
7. **Run the tests** and make sure they pass; then briefly break the code (or reason about it) to confirm each test would fail.

## Output
- The test file(s), following project conventions.
- A short list of behaviours covered and any you intentionally skipped.
