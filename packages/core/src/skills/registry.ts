import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";

export interface Skill {
  /** Folder / slug name, e.g. "code-review". */
  name: string;
  /** One-line description from frontmatter (used by agents to decide when to load it). */
  description: string;
  /** Optional tags from frontmatter. */
  tags: string[];
  /** Markdown body (instructions) without frontmatter. */
  body: string;
  /** Full SKILL.md file contents including frontmatter. */
  raw: string;
  /** Extra files that ship with the skill (relative paths). */
  files: string[];
}

export type SkillSummary = Pick<Skill, "name" | "description" | "tags">;

/** Loads skills from a directory of `<name>/SKILL.md` folders (Agent Skills format). */
export class SkillRegistry {
  private skills = new Map<string, Skill>();

  constructor(private readonly dir: string) {
    this.reload();
  }

  reload(): void {
    this.skills.clear();
    if (!fs.existsSync(this.dir)) return;
    for (const entry of fs.readdirSync(this.dir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const skillDir = path.join(this.dir, entry.name);
      const file = path.join(skillDir, "SKILL.md");
      if (!fs.existsSync(file)) continue;
      const raw = fs.readFileSync(file, "utf8");
      const parsed = matter(raw);
      const data = parsed.data as Record<string, unknown>;
      const name = typeof data.name === "string" ? data.name : entry.name;
      this.skills.set(name, {
        name,
        description: typeof data.description === "string" ? data.description : "",
        tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
        body: parsed.content.trim(),
        raw,
        files: listFiles(skillDir).filter((f) => f !== "SKILL.md"),
      });
    }
  }

  list(): SkillSummary[] {
    return [...this.skills.values()]
      .map(({ name, description, tags }) => ({ name, description, tags }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  get(name: string): Skill | undefined {
    return this.skills.get(name);
  }

  search(query: string): SkillSummary[] {
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (terms.length === 0) return this.list();
    return [...this.skills.values()]
      .map((s) => {
        const hay = `${s.name} ${s.description} ${s.tags.join(" ")} ${s.body}`.toLowerCase();
        const score = terms.reduce((acc, t) => acc + (s.name.includes(t) ? 5 : 0) + (hay.includes(t) ? 1 : 0), 0);
        return { s, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .map(({ s }) => ({ name: s.name, description: s.description, tags: s.tags }));
  }

  readFile(name: string, relPath: string): string | undefined {
    const skill = this.skills.get(name);
    if (!skill || !skill.files.includes(relPath)) return undefined;
    return fs.readFileSync(path.join(this.dir, name, relPath), "utf8");
  }
}

function listFiles(dir: string, prefix = ""): string[] {
  const out: string[] = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${e.name}` : e.name;
    if (e.isDirectory()) out.push(...listFiles(path.join(dir, e.name), rel));
    else out.push(rel);
  }
  return out;
}
