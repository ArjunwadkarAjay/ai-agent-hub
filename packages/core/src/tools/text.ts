import crypto from "node:crypto";
import { z } from "zod";
import { createTwoFilesPatch } from "diff";
import { defineTool, SCOPES } from "./types.js";

export const regexTest = defineTool({
  name: "regex_test",
  title: "Regex test",
  description: "Test a JavaScript regular expression against input text and return all matches with groups and indices.",
  scope: SCOPES.TOOLS_BASIC,
  input: z.object({
    pattern: z.string(),
    flags: z.string().default("g").describe("Regex flags, e.g. 'gi'"),
    text: z.string(),
  }),
  run: ({ pattern, flags, text }) => {
    const f = flags.includes("g") ? flags : flags + "g";
    const re = new RegExp(pattern, f);
    const matches = [...text.matchAll(re)].slice(0, 500).map((m) => ({
      match: m[0],
      index: m.index,
      groups: m.slice(1),
      named: m.groups ?? null,
    }));
    return { valid: true, count: matches.length, matches };
  },
});

export const jsonValidateFormat = defineTool({
  name: "json_validate_format",
  title: "JSON validate & format",
  description: "Validate JSON text; return a formatted (or minified) version, or the parse error with position.",
  scope: SCOPES.TOOLS_BASIC,
  input: z.object({
    text: z.string(),
    indent: z.number().int().min(0).max(8).default(2).describe("0 = minify"),
    sortKeys: z.boolean().default(false),
  }),
  run: ({ text, indent, sortKeys }) => {
    try {
      let value = JSON.parse(text);
      if (sortKeys) value = sortDeep(value);
      return { valid: true, formatted: JSON.stringify(value, null, indent || undefined) };
    } catch (e) {
      return { valid: false, error: (e as Error).message };
    }
  },
});

function sortDeep(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortDeep);
  if (v && typeof v === "object") {
    return Object.fromEntries(
      Object.keys(v as object)
        .sort()
        .map((k) => [k, sortDeep((v as Record<string, unknown>)[k])]),
    );
  }
  return v;
}

export const encodeDecode = defineTool({
  name: "encode_decode",
  title: "Encode / decode",
  description: "Encode or decode text as base64, base64url, URL (percent) encoding, or hex.",
  scope: SCOPES.TOOLS_BASIC,
  input: z.object({
    text: z.string(),
    format: z.enum(["base64", "base64url", "url", "hex"]),
    direction: z.enum(["encode", "decode"]),
  }),
  run: ({ text, format, direction }) => {
    if (format === "url") {
      return { result: direction === "encode" ? encodeURIComponent(text) : decodeURIComponent(text) };
    }
    return {
      result:
        direction === "encode"
          ? Buffer.from(text, "utf8").toString(format)
          : Buffer.from(text, format).toString("utf8"),
    };
  },
});

export const hash = defineTool({
  name: "hash",
  title: "Hash",
  description: "Compute a hash digest (md5, sha1, sha256, sha512) of text, optionally as HMAC with a key.",
  scope: SCOPES.TOOLS_BASIC,
  input: z.object({
    text: z.string(),
    algorithm: z.enum(["md5", "sha1", "sha256", "sha512"]).default("sha256"),
    encoding: z.enum(["hex", "base64"]).default("hex"),
    hmacKey: z.string().optional(),
  }),
  run: ({ text, algorithm, encoding, hmacKey }) => {
    const h = hmacKey ? crypto.createHmac(algorithm, hmacKey) : crypto.createHash(algorithm);
    return { algorithm, hmac: Boolean(hmacKey), digest: h.update(text, "utf8").digest(encoding) };
  },
});

export const uuidGenerate = defineTool({
  name: "uuid_generate",
  title: "UUID generate",
  description: "Generate one or more random v4 UUIDs.",
  scope: SCOPES.TOOLS_BASIC,
  input: z.object({ count: z.number().int().min(1).max(100).default(1) }),
  run: ({ count }) => ({ uuids: Array.from({ length: count }, () => crypto.randomUUID()) }),
});

export const jwtDecode = defineTool({
  name: "jwt_decode",
  title: "JWT decode",
  description: "Decode a JWT's header and payload WITHOUT verifying the signature. Reports exp/iat/nbf as ISO dates.",
  scope: SCOPES.TOOLS_BASIC,
  input: z.object({ token: z.string() }),
  run: ({ token }) => {
    const parts = token.trim().split(".");
    if (parts.length < 2) throw new Error("Not a JWT: expected header.payload.signature");
    const dec = (p: string) => JSON.parse(Buffer.from(p, "base64url").toString("utf8"));
    const header = dec(parts[0]);
    const payload = dec(parts[1]);
    const times: Record<string, string> = {};
    for (const k of ["exp", "iat", "nbf"]) {
      if (typeof payload[k] === "number") times[k] = new Date(payload[k] * 1000).toISOString();
    }
    const expired = typeof payload.exp === "number" ? payload.exp * 1000 < Date.now() : null;
    return { header, payload, times, expired, signatureVerified: false };
  },
});

export const diffText = defineTool({
  name: "diff_text",
  title: "Diff text",
  description: "Produce a unified diff between two texts.",
  scope: SCOPES.TOOLS_BASIC,
  input: z.object({
    before: z.string(),
    after: z.string(),
    fileName: z.string().default("file"),
    context: z.number().int().min(0).max(20).default(3),
  }),
  run: ({ before, after, fileName, context }) => ({
    diff: createTwoFilesPatch(`a/${fileName}`, `b/${fileName}`, before, after, undefined, undefined, { context }),
    identical: before === after,
  }),
});
