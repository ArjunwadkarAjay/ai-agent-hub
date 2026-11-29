import { z } from "zod";
import { defineTool, SCOPES } from "./types.js";

export const listSkills = defineTool({
  name: "list_skills",
  title: "List skills",
  description: "List all reusable coding skills available on this hub (name, description, tags).",
  scope: SCOPES.SKILLS_READ,
  input: z.object({}),
  run: (_args, { skills }) => skills.list(),
});

export const getSkill = defineTool({
  name: "get_skill",
  title: "Get skill",
  description: "Get the full instructions (SKILL.md body) of a skill by name. Follow the returned instructions to perform the task.",
  scope: SCOPES.SKILLS_READ,
  input: z.object({ name: z.string().describe("Skill name, e.g. code-review") }),
  run: ({ name }, { skills }) => {
    const s = skills.get(name);
    if (!s) throw new Error(`Unknown skill "${name}". Use list_skills to see available skills.`);
    return { name: s.name, description: s.description, tags: s.tags, instructions: s.body, files: s.files };
  },
});

export const searchSkills = defineTool({
  name: "search_skills",
  title: "Search skills",
  description: "Search skills by keywords (matches name, description, tags and body).",
  scope: SCOPES.SKILLS_READ,
  input: z.object({ query: z.string().describe("Keywords, e.g. 'unit tests'") }),
  run: ({ query }, { skills }) => skills.search(query),
});
