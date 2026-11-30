// Verifies translations: every locale has exactly the English keys with the same {placeholders},
// and every static t("key") used in the source exists in en.json.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = path.join(root, "src/i18n/locales");
const flat = (o, p = "") =>
  Object.entries(o).flatMap(([k, v]) => (typeof v === "string" ? [[p + k, v]] : flat(v, `${p}${k}.`)));
const varList = (s) => [...new Set([...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort();
const vars = (s) => varList(s).join(",");
// Plural forms may drop the number (e.g. Arabic "two users" is one word) but never add new placeholders.
const subset = (a, b) => varList(a).every((v) => varList(b).includes(v));
const ticks = (s) => (s.match(/`/g) ?? []).length;

const en = new Map(flat(JSON.parse(fs.readFileSync(path.join(dir, "en.json"), "utf8"))));
// Plural keys (x.one, x.few, …) vary by language; only ".other" is required.
const PLURAL = /\.(zero|one|two|few|many|other)$/;
const pluralBase = (k) => (PLURAL.test(k) && en.has(k.replace(PLURAL, ".other")) ? k.replace(PLURAL, "") : null);
let errors = 0;
const fail = (msg) => (errors++, console.error("✗ " + msg));

for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".json") && f !== "en.json")) {
  const loc = new Map(flat(JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"))));
  for (const [k, v] of en) {
    if (!loc.has(k)) {
      if (!(pluralBase(k) && !k.endsWith(".other"))) fail(`${file}: missing ${k}`);
    }
    else {
      const okVars = pluralBase(k) ? subset(loc.get(k), v) : vars(loc.get(k)) === vars(v);
      if (!okVars) fail(`${file}: ${k} placeholders {${vars(loc.get(k))}} ≠ {${vars(v)}}`);
      if (ticks(loc.get(k)) !== ticks(v)) fail(`${file}: ${k} has ${ticks(loc.get(k))} backticks, expected ${ticks(v)}`);
    }
  }
  for (const [k, v] of loc) {
    if (en.has(k)) continue;
    const base = pluralBase(k);
    if (!base) fail(`${file}: extra key ${k}`);
    else if (!subset(v, en.get(`${base}.other`))) fail(`${file}: ${k} placeholders differ from ${base}.other`);
  }
}

const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
for (const f of walk(path.join(root, "src")).filter((f) => f.endsWith(".tsx"))) {
  const src = fs.readFileSync(f, "utf8");
  for (const m of src.matchAll(/\bt\(\s*"([\w.:-]+)"(\s*,\s*\{[^}]*count)?/g)) {
    const k = m[1];
    const ok = m[2] ? en.has(`${k}.other`) : en.has(k);
    if (!ok) fail(`${path.relative(root, f)}: unknown key ${k}`);
  }
}

if (errors) {
  console.error(`\n${errors} i18n problem(s)`);
  process.exit(1);
}
console.log(`i18n ok: ${en.size} keys, ${fs.readdirSync(dir).length} locales`);
