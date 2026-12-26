export type Skill = { name: string; description: string; text: string };

/** Reads a skill file: a short head between `---` lines, then the instructions. */
export function readSkill(source: string): Skill {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/.exec(source.trim());
  const field = (name: string) => new RegExp(`^${name}:\\s*(.+)$`, "m").exec(m?.[1] ?? "")?.[1]?.trim() ?? "";
  if (!m || !field("name") || !field("description")) throw new Error("A skill needs a name and a description");
  return { name: field("name"), description: field("description"), text: m[2]!.trim() };
}
