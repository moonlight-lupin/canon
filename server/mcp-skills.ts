// Canon's skill over the AI connection (0.24.0): the MCP Skills extension (io.modelcontextprotocol/skills, SEP-2640).
// An app that takes skills this way lists them (skills/list, skills/get) and reads their files as skill:// resources,
// always the ones that belong to this version of Canon. Other apps see the same files as ordinary resources, and have
// the prompts and the handbook. The files are skills/canon, the folder a person can also install by hand.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { SkillsExtension } from '@modelcontextprotocol/server/ext/skills';

const DIR = path.resolve(import.meta.dirname, '../skills/canon');

interface SkillFile {
  uri: string;
  text: string;
  digest: string;
  size: number;
}
interface Skill {
  uri: string;
  name: string;
  description: string;
  files: SkillFile[];
}

/** The skill's name and description, from the lines between --- at the top of SKILL.md. */
function frontmatter(md: string): { name: string; description: string } {
  const head = /^---\n([\s\S]*?)\n---\n/.exec(md)?.[1] ?? '';
  const field = (k: string) => new RegExp(`^${k}: *(.+)$`, 'm').exec(head)?.[1].trim() ?? '';
  return { name: field('name'), description: field('description') };
}

/** The skill in a folder; null without one (exported for its test). */
export function readSkill(dir = DIR): Skill | null {
  // LF line ends whatever the computer: the digest is of the very text that is sent
  const read = (f: string) => fs.readFileSync(path.join(dir, f), 'utf8').replace(/\r\n/g, '\n');
  try {
    const { name, description } = frontmatter(read('SKILL.md'));
    if (!name) return null;
    const refs = fs.readdirSync(path.join(dir, 'references')).filter((f) => f.endsWith('.md')).sort().map((f) => `references/${f}`);
    const files = ['SKILL.md', ...refs].map((f) => {
      const text = read(f);
      const bytes = Buffer.from(text, 'utf8');
      return { uri: `skill://${name}/${f}`, text, digest: `sha256:${crypto.createHash('sha256').update(bytes).digest('hex')}`, size: bytes.length };
    });
    return { uri: files[0].uri, name, description, files };
  } catch {
    return null; // an installation without the skills folder: nothing to offer
  }
}
/** Read once: the files change only with Canon itself. */
let cached: Skill | null | undefined;
export const canonSkill = () => (cached === undefined ? (cached = readSkill()) : cached);

const entry = (s: Skill) => ({
  uri: s.uri, frontmatter: { name: s.name, description: s.description },
  resources: s.files.map(({ uri, digest, size }) => ({ uri, digest, size })),
});

/**
 * The skill as an extension of the MCP server, for both versions of MCP. Claude asks for skills only over 2026-07-28
 * (0.25.0). An app may keep them for an hour, and they are the same for everyone.
 */
let extension: SkillsExtension[] | undefined;
export function skillsExtension(): SkillsExtension[] {
  if (extension) return extension;
  const s = canonSkill();
  if (!s) return (extension = []);
  const file = (f: SkillFile) => f.uri.slice(`skill://${s.name}/`.length);
  return (extension = [new SkillsExtension({
    cacheHint: { ttlMs: 3_600_000, cacheScope: 'public' },
    source: {
      list: async () => ({ skills: [entry(s)] }),
      get: async (uri) => (uri === s.uri ? entry(s) : undefined),
      read: async (uri) => {
        const f = s.files.find((x) => x.uri === uri);
        return f && { text: f.text, mimeType: 'text/markdown' };
      },
      listResources: async () => s.files.map((f) => ({
        name: `${s.name}/${file(f)}`, uri: f.uri, title: f.uri === s.uri ? 'Canon skill' : `Canon skill: ${file(f)}`,
        description: f.uri === s.uri ? s.description : `Part of the skill ${s.uri}`, mimeType: 'text/markdown', size: f.size,
      })),
    },
  })]);
}
