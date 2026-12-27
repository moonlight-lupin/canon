// 0.25.0: one address answers two versions of MCP. The same checks, through a real client, on each: what a connection
// may do, the activity log, the playbooks, guides and skill; then what only 2026-07-28 has. Fictional data.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { skillEntry } from '@modelcontextprotocol/server/ext/skills';
import { z } from 'zod';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'canon-mcp-versions-'));
process.env.CANON_DB = path.join(tmp, 'canon.db');
process.env.CANON_PUBLIC_URL = 'http://127.0.0.1';
delete process.env.CANON_TRUST_PROXY;

const { createApp } = await import('../server/app.ts');
const { createUser } = await import('../server/auth.ts');
const { getSettings, updateSettings } = await import('../server/repo/settings.ts');
const { all, closeDb } = await import('../server/db.ts');

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const NEW = '2026-07-28';
const REDIRECT = 'https://claude.ai/api/mcp/auth_callback';
let server: Server;
let base = '';
let rw = '';
let ro = '';

const setModules = (patch: Json) => {
  const cur = getSettings().mcp;
  updateSettings({ mcp: { ...cur, enabled: true, modules: { ...cur.modules, ...patch } } });
};

/** Signs in and allows an assistant, as claude.ai does: the token it gets works with either version. */
async function signIn(scope: string) {
  const json = { 'Content-Type': 'application/json' };
  // application_type: asked for by 2026-07-28 when an app registers itself
  const r = await fetch(`${base}/oauth/register`, { method: 'POST', headers: json, body: JSON.stringify({ client_name: 'Assistant (test)', redirect_uris: [REDIRECT], application_type: 'web' }) });
  assert.equal(r.status, 201);
  const { client_id } = (await r.json()) as Json;
  const l = await fetch(`${base}/api/login`, { method: 'POST', headers: json, body: JSON.stringify({ username: 'admin', password: 'correct-horse-1' }) });
  const cookie = l.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  const { csrf } = (await l.json()) as Json;
  const verifier = crypto.randomBytes(32).toString('base64url');
  const code_challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  const a = await fetch(`${base}/oauth/authorize`, { method: 'POST', redirect: 'manual', headers: { Cookie: cookie }, body: new URLSearchParams({ response_type: 'code', client_id, redirect_uri: REDIRECT, code_challenge, code_challenge_method: 'S256', scope, csrf, decision: 'allow' }) });
  const code = new URL(a.headers.get('location')!).searchParams.get('code')!;
  const t = await fetch(`${base}/oauth/token`, { method: 'POST', body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT, client_id, code_verifier: verifier }) });
  return ((await t.json()) as Json).access_token as string;
}

const VERSIONS = ['2025-11-25', NEW];
async function client(version: string, token = rw) {
  const c = new Client({ name: 'test', version: '1' }, { versionNegotiation: { mode: version === NEW ? { pin: NEW } : 'legacy' } });
  await c.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`), { requestInit: { headers: { Authorization: `Bearer ${token}` } } }));
  assert.equal(c.getNegotiatedProtocolVersion(), version);
  return c;
}

/** A request of 2026-07-28 as it goes over the wire, for what the client library doesn't show. */
async function raw(method: string, params: Json = {}, headers: Record<string, string> = {}, version = NEW) {
  const _meta = { 'io.modelcontextprotocol/protocolVersion': version, 'io.modelcontextprotocol/clientInfo': { name: 't', version: '1' }, 'io.modelcontextprotocol/clientCapabilities': {} };
  const name = params.name ?? params.uri;
  const r = await fetch(`${base}/mcp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', Authorization: `Bearer ${rw}`, 'Mcp-Protocol-Version': version, 'Mcp-Method': method, ...(name ? { 'Mcp-Name': name } : {}), ...headers },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: { ...params, _meta } }),
  });
  return { status: r.status, type: r.headers.get('content-type') ?? '', body: (await r.json()) as Json };
}

before(async () => {
  await createUser({ username: 'admin', display_name: 'Admin Example', password: 'correct-horse-1', role: 'admin' });
  setModules({ services: 'write', templates: 'write', library: 'write', volunteers: 'write', members: 'read', groups: 'read', admin: 'read' });
  server = createApp().listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  rw = await signIn('canon:read canon:write');
  ro = await signIn('canon:read');
});
after(async () => {
  server.closeAllConnections();
  await new Promise((r) => server.close(r));
  closeDb();
  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
});

for (const v of VERSIONS) {
  test(`${v}: tools by the connection's rights, a result, and each call in the activity log once`, async () => {
    const [w, r] = [await client(v), await client(v, ro)];
    const names = async (c: Client) => (await c.listTools()).tools.map((t) => t.name);
    assert.ok((await names(w)).includes('canon_save_song'));
    assert.ok((await names(r)).includes('canon_search_library'));
    assert.ok(!(await names(r)).includes('canon_save_song'), 'a connection for reading has no tool that writes');

    const from = all<{ id: number }>('SELECT id FROM mcp_audit').length;
    const who = (await w.callTool({ name: 'canon_whoami', arguments: { brief: true } })) as Json;
    assert.equal(JSON.parse(who.content[0].text).data.user.name, 'Admin Example');
    const bad = (await w.callTool({ name: 'canon_get_person', arguments: { id: 'Tan Example' } })) as Json;
    assert.equal(bad.isError, true, 'the model reads what was wrong with its arguments');
    assert.match(bad.content[0].text, /canon_get_person/);
    // a tool this connection doesn't have: in the answer on 2025, an error of the request on 2026-07-28
    const hidden = r.callTool({ name: 'canon_save_song', arguments: { fields: { title: 'X' } } });
    if (v === NEW) await assert.rejects(hidden, (e: Json) => e.code === -32602 && /canon_save_song not found/.test(e.message));
    else assert.match(((await hidden) as Json).content[0].text, /canon_save_song not found/);
    const log = all<{ tool: string; ok: number; args: string }>('SELECT tool, ok, args FROM mcp_audit ORDER BY id').slice(from);
    assert.deepEqual(log.map((x) => [x.tool, x.ok]), [['canon_whoami', 1], ['canon_get_person', 0], ['canon_save_song', 0]]);
    assert.doesNotMatch(JSON.stringify(log), /Tan Example/, 'a name typed in the wrong place is not kept');
    await w.close();
    await r.close();
  });

  test(`${v}: playbooks, guides, instructions and the skill`, async () => {
    const c = await client(v);
    assert.ok((await c.listPrompts()).prompts.some((p) => p.name === 'plan_service'));
    assert.match(((await c.getPrompt({ name: 'plan_service', arguments: {} })).messages[0].content as Json).text, /canon_find_services/);
    assert.match(((await c.readResource({ uri: 'canon://guide/agents' })).contents[0] as Json).text, /Canon/);
    assert.match(c.getInstructions()!, /PRECEDENT FIRST/);
    const caps = c.getServerCapabilities() as Json;
    assert.deepEqual(caps.extensions, { 'io.modelcontextprotocol/skills': {} });
    assert.equal(caps.tools.listChanged, false, 'no connection kept open for news that never comes');
    const [skill] = ((await c.request({ method: 'skills/list', params: {} } as never, z.any() as never)) as Json).skills;
    for (const f of skill.resources) {
      const text = Buffer.from(((await c.readResource({ uri: f.uri })).contents[0] as Json).text, 'utf8');
      assert.equal(`sha256:${crypto.createHash('sha256').update(text).digest('hex')}`, f.digest, f.uri);
    }
    await c.close();
  });

  test(`${v}: a change of the church's settings holds from the next request`, async () => {
    const c = await client(v);
    setModules({ library: 'off' });
    try {
      assert.ok(!(await c.listTools()).tools.some((t) => t.name === 'canon_search_library'));
    } finally {
      setModules({ library: 'write' });
    }
    assert.ok((await c.listTools()).tools.some((t) => t.name === 'canon_search_library'));
    await c.close();
  });
}

test('both versions offer the same tools, playbooks and resources, in the same order', async () => {
  const [a, b] = await Promise.all(VERSIONS.map((v) => client(v)));
  const look = async (c: Client) => ({ tools: (await c.listTools()).tools, prompts: (await c.listPrompts()).prompts, resources: (await c.listResources()).resources });
  assert.deepEqual(await look(a), await look(b));
  await a.close();
  await b.close();
});

test('an app that takes either version gets the newer one', async () => {
  const c = new Client({ name: 'test', version: '1' }, { versionNegotiation: { mode: 'auto' } });
  await c.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`), { requestInit: { headers: { Authorization: `Bearer ${rw}` } } }));
  assert.equal(c.getNegotiatedProtocolVersion(), NEW);
  await c.close();
});

test('2026-07-28: what depends on the person is never kept for others; the skill, the same for all, may be', async () => {
  const d = await raw('server/discover');
  assert.deepEqual(d.body.result.supportedVersions, [NEW]);
  assert.match(d.type, /application\/json/);
  for (const r of [d, await raw('tools/list'), await raw('prompts/list'), await raw('resources/list')]) {
    assert.deepEqual([r.body.result.resultType, r.body.result.ttlMs, r.body.result.cacheScope], ['complete', 0, 'private']);
  }
  const s = await raw('skills/list');
  assert.deepEqual([s.body.result.resultType, s.body.result.ttlMs, s.body.result.cacheScope], ['complete', 3_600_000, 'public']);
  assert.equal((await raw('tools/call', { name: 'canon_whoami', arguments: {} })).body.result.resultType, 'complete');
});

test('2026-07-28: headers that say something else than the request, and a version nobody has, are refused', async () => {
  const from = all('SELECT id FROM mcp_audit').length;
  const name = await raw('tools/call', { name: 'canon_whoami', arguments: {} }, { 'Mcp-Name': 'canon_save_song' });
  assert.deepEqual([name.status, name.body.error.code], [400, -32020]);
  const method = await raw('tools/list', {}, { 'Mcp-Method': 'tools/call' });
  assert.deepEqual([method.status, method.body.error.code], [400, -32020]);
  const future = await raw('tools/list', {}, {}, '2099-01-01');
  assert.deepEqual([future.status, future.body.error.code, future.body.error.data.supported], [400, -32022, [NEW]]);
  assert.equal(all('SELECT id FROM mcp_audit').length, from, 'nothing was called');
  assert.equal((await raw('server/discover', {}, { Authorization: '' })).status, 401);
});

test('the skill keeps the rules of the Skills extension: name, description, files and digests', async () => {
  const dir = path.resolve(import.meta.dirname, '../skills/canon');
  const read = (f: string) => fs.readFileSync(path.join(dir, f), 'utf8').replace(/\r\n/g, '\n');
  const files = ['SKILL.md', ...fs.readdirSync(path.join(dir, 'references')).map((f) => `references/${f}`)];
  const checked = await skillEntry('canon-church-assistant', Object.fromEntries(files.map((f) => [f, read(f)])));
  const byUri = (s: Json) => ({ ...s, resources: [...s.resources].sort((a: Json, b: Json) => (a.uri < b.uri ? -1 : 1)) });
  const [ours] = (await raw('skills/list')).body.result.skills;
  assert.deepEqual(byUri(ours), byUri(checked), 'Claude leaves out a skill whose entry differs from its files');
});

// ---------------------------------------------------------------- the skill is found and loaded first (0.25.2)

const skillText = () => fs.readFileSync(path.resolve(import.meta.dirname, '../skills/canon/SKILL.md'), 'utf8').replace(/\r\n/g, '\n');
const sentences = (s: string) => s.split(/(?<=\.)\s+/);

test('the skill\u2019s description starts with what people ask for: an app may show only its beginning', async () => {
  const [skill] = (await raw('skills/list')).body.result.skills;
  const start = (skill.frontmatter.description as string).slice(0, 100);
  for (const w of [/services/i, /hymns/i, /rota/i, /bulletin/i, /崇拜/]) assert.match(start, w);
});

test('the skill\u2019s description names every part of Canon, within the 1,024 characters a skill may have', async () => {
  const [skill] = (await raw('skills/list')).body.result.skills;
  const text = skill.frontmatter.description as string;
  for (const w of [/lending/i, /equipment/i, /book-keeping/i, /claims/i, /monthly report/i, /melod(y|ies)/i, /templates/i, /administration/i]) assert.match(text, w);
  assert.ok(text.length <= 1024, `${text.length} characters`);
});

test('the instructions begin with loading the skill, and canon_whoami for an app that can\u2019t', async () => {
  for (const v of VERSIONS) {
    const c = await client(v);
    const text = c.getInstructions()!;
    const start = sentences(text).slice(0, 2).join(' ');
    assert.match(start, /load the skill canon-church-assistant first/i, v);
    assert.match(start, /can't, call canon_whoami/, v);
    assert.equal(text.match(/canon-church-assistant/g)!.length, 1, 'said once');
    await c.close();
  }
});

test('without the skills folder there is no skill, and the instructions don\u2019t mention one', async () => {
  const { readSkill } = await import('../server/mcp-skills.ts');
  const { instructions } = await import('../server/mcp.ts');
  assert.equal(readSkill(path.join(tmp, 'no-such-folder')), null);
  const levels = Object.fromEntries(Object.keys(getSettings().mcp.modules).map((m) => [m, 'read'])) as Json;
  assert.match(instructions(levels, false, ['en'], 'off'), /canon-church-assistant/, 'with the folder it does');
  const without = instructions(levels, false, ['en'], 'off', null);
  assert.doesNotMatch(without, /skill/i);
  assert.match(without, /PRECEDENT FIRST/, 'and the rest is there');
});

test('the skill asks for the long handbook only before larger tasks', () => {
  const step = /^2\. (.+)$/m.exec(skillText())![1];
  assert.match(step, /handbook/);
  assert.match(step, /only before (a )?larger tasks?/i);
  assert.doesNotMatch(step, /handbook once/);
});

test('canon_whoami says which Canon is running, in full and in brief, on a connection for reading too (0.25.2)', async () => {
  const { version } = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, '../package.json'), 'utf8')) as { version: string };
  for (const v of VERSIONS) for (const token of [rw, ro]) for (const args of [{}, { brief: true }]) {
    const c = await client(v, token);
    const r = (await c.callTool({ name: 'canon_whoami', arguments: args })) as Json;
    assert.deepEqual(JSON.parse(r.content[0].text).data.canon, { version }, `${v} ${JSON.stringify(args)}`);
    await c.close();
  }
});
