// Canon's skill over the AI connection (0.24.0): the MCP Skills extension (io.modelcontextprotocol/skills, SEP-2640).
// An app that takes skills this way lists them (skills/list, skills/get) and reads their files as skill:// resources,
// always the ones that belong to this version of Canon. Other apps see the same files as ordinary resources, and have
// the prompts and the handbook. The files are skills/canon, the folder a person can also install by hand.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { ErrorCode, McpError } from '@modelcontextprotocol/sdk/types.js';

export const SKILLS_EXTENSION = 'io.modelcontextprotocol/skills';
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

function readSkill(): Skill | null {
  // LF line ends whatever the computer: the digest is of the very text that is sent
  const read = (f: string) => fs.readFileSync(path.join(DIR, f), 'utf8').replace(/\r\n/g, '\n');
  try {
    const { name, description } = frontmatter(read('SKILL.md'));
    if (!name) return null;
    const refs = fs.readdirSync(path.join(DIR, 'references')).filter((f) => f.endsWith('.md')).sort().map((f) => `references/${f}`);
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
/** How long an app may keep an answer (an hour), and that it is the same for everyone. */
const KEEP = { resultType: 'complete', ttlMs: 3_600_000, cacheScope: 'public' } as const;

const ListRequest = z.object({ method: z.literal('skills/list'), params: z.looseObject({}).optional() });
const GetRequest = z.object({ method: z.literal('skills/get'), params: z.looseObject({ uri: z.string() }) });

/** Before the server connects: its capabilities can't be added to afterwards. */
export function registerSkills(server: McpServer) {
  const s = canonSkill();
  if (!s) return;
  for (const f of s.files) {
    const file = f.uri.slice(`skill://${s.name}/`.length);
    server.registerResource(`${s.name}/${file}`, f.uri, {
      title: file === 'SKILL.md' ? 'Canon skill' : `Canon skill: ${file}`,
      description: file === 'SKILL.md' ? s.description : `Part of the skill ${s.uri}`, mimeType: 'text/markdown', size: f.size,
    }, () => ({ contents: [{ uri: f.uri, mimeType: 'text/markdown', text: f.text }] }));
  }
  server.server.registerCapabilities({ extensions: { [SKILLS_EXTENSION]: {} } });
  server.server.setRequestHandler(ListRequest, () => ({ ...KEEP, skills: [entry(s)] }));
  server.server.setRequestHandler(GetRequest, (r) => {
    if (r.params.uri !== s.uri) throw new McpError(ErrorCode.InvalidParams, `There is no skill ${r.params.uri}`);
    return { ...KEEP, skill: entry(s) };
  });
}
