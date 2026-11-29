import { z } from "zod";
import { defineTool, SCOPES } from "./types.js";

const SEMVER =
  /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/;

interface Semver {
  major: number;
  minor: number;
  patch: number;
  prerelease: string[];
  build: string | null;
}

export function parseSemver(v: string): Semver | null {
  const m = SEMVER.exec(v.trim());
  if (!m) return null;
  return { major: +m[1], minor: +m[2], patch: +m[3], prerelease: m[4] ? m[4].split(".") : [], build: m[5] ?? null };
}

export function compareSemver(a: Semver, b: Semver): -1 | 0 | 1 {
  for (const k of ["major", "minor", "patch"] as const) {
    if (a[k] !== b[k]) return a[k] < b[k] ? -1 : 1;
  }
  if (!a.prerelease.length && !b.prerelease.length) return 0;
  if (!a.prerelease.length) return 1;
  if (!b.prerelease.length) return -1;
  const n = Math.max(a.prerelease.length, b.prerelease.length);
  for (let i = 0; i < n; i++) {
    const x = a.prerelease[i];
    const y = b.prerelease[i];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    if (x === y) continue;
    const xn = /^\d+$/.test(x);
    const yn = /^\d+$/.test(y);
    if (xn && yn) return +x < +y ? -1 : 1;
    if (xn) return -1;
    if (yn) return 1;
    return x < y ? -1 : 1;
  }
  return 0;
}

export const semverCompare = defineTool({
  name: "semver_compare",
  title: "SemVer compare",
  description: "Parse and compare two semantic versions (SemVer 2.0). Returns -1, 0 or 1 and the bump type between them.",
  scope: SCOPES.TOOLS_BASIC,
  input: z.object({ a: z.string(), b: z.string() }),
  run: ({ a, b }) => {
    const pa = parseSemver(a);
    const pb = parseSemver(b);
    if (!pa || !pb) throw new Error(`Invalid semver: ${!pa ? a : b}`);
    const result = compareSemver(pa, pb);
    const diff =
      pa.major !== pb.major ? "major" : pa.minor !== pb.minor ? "minor" : pa.patch !== pb.patch ? "patch" : result !== 0 ? "prerelease" : "none";
    return { result, relation: result < 0 ? "a < b" : result > 0 ? "a > b" : "a == b", difference: diff, a: pa, b: pb };
  },
});

const CC_TYPES = ["feat", "fix", "docs", "style", "refactor", "perf", "test", "build", "ci", "chore", "revert"];
const CC_HEADER = /^(?<type>[a-z]+)(?:\((?<scope>[^()\r\n]+)\))?(?<breaking>!)?: (?<subject>.+)$/;

export const conventionalCommitLint = defineTool({
  name: "conventional_commit_lint",
  title: "Conventional commit lint",
  description: "Lint a commit message against the Conventional Commits 1.0 spec. Returns parsed parts and a list of problems.",
  scope: SCOPES.TOOLS_BASIC,
  input: z.object({
    message: z.string(),
    allowedTypes: z.array(z.string()).optional().describe("Override allowed types"),
    maxHeaderLength: z.number().int().default(72),
  }),
  run: ({ message, allowedTypes, maxHeaderLength }) => {
    const types = allowedTypes ?? CC_TYPES;
    const lines = message.replace(/\r\n/g, "\n").split("\n");
    const header = lines[0] ?? "";
    const errors: string[] = [];
    const warnings: string[] = [];
    const m = CC_HEADER.exec(header);
    if (!m?.groups) {
      errors.push('Header must match "type(scope)!: subject"');
    } else {
      if (!types.includes(m.groups.type)) errors.push(`Unknown type "${m.groups.type}" (allowed: ${types.join(", ")})`);
      if (/\.$/.test(m.groups.subject)) warnings.push("Subject should not end with a period");
      if (/^[A-Z]/.test(m.groups.subject)) warnings.push("Subject usually starts lowercase");
    }
    if (header.length > maxHeaderLength) errors.push(`Header is ${header.length} chars (max ${maxHeaderLength})`);
    if (lines.length > 1 && lines[1] !== "") errors.push("Body must be separated from header by a blank line");
    const body = lines.slice(2).join("\n");
    const breaking = Boolean(m?.groups?.breaking) || /^BREAKING[ -]CHANGE: /m.test(body);
    return {
      valid: errors.length === 0,
      errors,
      warnings,
      parsed: m?.groups ? { type: m.groups.type, scope: m.groups.scope ?? null, subject: m.groups.subject, breaking } : null,
    };
  },
});
