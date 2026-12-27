// 0.24.0: an AI assistant makes slide and bulletin templates of its own, and Canon's skill comes over the connection.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { z } from 'zod';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'canon-looks-'));
process.env.CANON_DB = path.join(tmp, 'canon.db');
const { seed } = await import('../server/seed/index.ts');
await seed();
const D = await import('../server/db.ts');
const P = await import('../server/repo/presentation.ts');
const svc = await import('../server/repo/services.ts');
const { createUser } = await import('../server/auth.ts');
const { getSettings, updateSettings } = await import('../server/repo/settings.ts');
const { buildServer } = await import('../server/mcp.ts');
const { churchToday } = await import('../server/lib/dates.ts');

type Json = any;
const admin = await createUser({ username: 'admin', display_name: 'Pastor Example', password: 'correct-horse-1', role: 'admin' });
const connect = async (templates: 'off' | 'read' | 'write', scopes = ['canon:read', 'canon:write']) => {
  const cur = getSettings().mcp;
  updateSettings({ mcp: { ...cur, enabled: true, modules: { ...cur.modules, templates, services: 'write' } } });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await buildServer({ user: admin, clientId: 'test', scopes: new Set(scopes) } as never, 'https://canon.example.org').connect(a);
  const c = new Client({ name: 'test', version: '1' });
  await c.connect(b);
  const call = async (name: string, args: Json) => {
    const r = await c.callTool({ name, arguments: args }) as Json;
    let j: Json;
    try { j = JSON.parse(r.content[0].text); } catch { j = { error: r.content[0].text }; }
    return { bad: !!r.isError, error: j.error as string, data: j.data };
  };
  return { c, call };
};
const { c, call } = await connect('write');
after(async () => {
  await c.close();
  D.closeDb();
  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
});
const slideCount = () => P.listThemes().length;

test('an assistant copies a slide template, changes the copy and gives a preview link', async () => {
  const src = P.listThemes().find((x) => x.builtin === 'papyrus')!;
  const before = JSON.stringify(src);
  const made = await call('canon_save_template', { kind: 'slide', copy_from: src.id, name: { en: 'Evening', zh: '晚间' }, settings: { bg: '#101820', scale: 1.1, max_lines_multi: 2, base: 'dark' } });
  assert.equal(made.bad, false, made.error);
  assert.equal(made.data.created, true);
  assert.equal(made.data.preview, `https://canon.example.org/slide-templates?edit=${made.data.id}`);
  const id = made.data.id;
  const more = await call('canon_save_template', { kind: 'slide', id, settings: { align: 'left' } });
  assert.equal(more.bad, false, more.error);
  const t = P.getTheme(id);
  assert.deepEqual([t.vars.bg, t.vars.scale, t.vars.max_lines_multi, t.vars.align, t.base, t.vars.fg, t.name.en], ['#101820', 1.1, 2, 'left', 'dark', src.vars.fg, 'Evening']);
  assert.equal(JSON.stringify(P.getTheme(src.id)), before, 'the one copied is as it was');
  const read = await call('canon_get_templates', { kind: 'slide', id });
  assert.equal(read.data.can_change, true);
  assert.equal(read.data.settings.bg, '#101820');
  assert.ok(read.data.choices.font_sc.length > 2);
  // every setting it reads can be sent back
  const back = await call('canon_save_template', { kind: 'slide', id, settings: read.data.settings });
  assert.equal(back.bad, false, back.error);
});

test('a bulletin template: paper, cover, page layout; what is read can be sent back', async () => {
  for (const b of P.listTemplates()) {
    const r = await call('canon_get_templates', { kind: 'bulletin', id: b.id });
    const copy = await call('canon_save_template', { kind: 'bulletin', copy_from: b.id, name: { en: `Copy of ${b.id}` }, settings: r.data.settings });
    assert.equal(copy.bad, false, copy.error);
    assert.deepEqual(P.getTemplate(copy.data.id).options, b.options);
    assert.deepEqual(P.getTemplate(copy.data.id).description, {}, 'not the words about the one it was copied from');
  }
  const r = await call('canon_save_template', {
    kind: 'bulletin', name: { en: 'Large A4' }, description: { en: 'For the evening service' },
    settings: { paper: 'a4', font_pt: 13, cover: 'banner', banner: { bg: '#203040' }, print: { song: 'title' },
      page_layout: [{ type: 'cover' }, { type: 'order' }, { type: 'page_break' }, { type: 'announcements', heading: { en: 'News' } }, { type: 'ccli_contact', last_page: true }] },
  });
  assert.equal(r.bad, false, r.error);
  const o = P.getTemplate(r.data.id).options;
  assert.deepEqual([o.paper, o.font_pt, o.cover, o.banner.bg, o.print.song, o.print.scripture], ['a4', 13, 'banner', '#203040', 'title', 'full']);
  assert.deepEqual(o.page_layout.map((s) => s.type), ['cover', 'order', 'page_break', 'announcements', 'ccli_contact']);
  assert.match(r.data.preview, /\/bulletin-templates\?edit=\d+$/);
});

test('Canon’s own, the church’s and the default templates are refused', async () => {
  for (const kind of ['slide', 'bulletin'] as const) {
    const builtin = (kind === 'slide' ? P.listThemes() : P.listTemplates()).find((x) => x.builtin)!;
    const patch = { kind, id: builtin.id, name: { en: 'Mine now' } };
    assert.match((await call('canon_save_template', patch)).error, /Canon’s own templates.*make a copy/);
    const theirs = kind === 'slide' ? P.duplicateTheme(builtin.id) : P.duplicateTemplate(builtin.id);
    assert.match((await call('canon_save_template', { ...patch, id: theirs.id })).error, /made by someone at the church/);
    const mine = await call('canon_save_template', { kind, name: { en: 'By the assistant' } });
    // the church takes it up as its default: no longer the assistant's to change
    P.setDefaults(kind === 'slide' ? { slide_theme_id: mine.data.id } : { bulletin_template_id: mine.data.id });
    assert.match((await call('canon_save_template', { ...patch, id: mine.data.id })).error, /church’s default/);
    const read = await call('canon_get_templates', { kind, id: mine.data.id });
    assert.equal(read.data.can_change, false);
    P.setDefaults(kind === 'slide' ? { slide_theme_id: null } : { bulletin_template_id: null });
    assert.equal((await call('canon_save_template', { ...patch, id: mine.data.id })).bad, false);
  }
});

test('one that a coming service or an order of worship uses is refused; a past service doesn’t matter', async () => {
  const today = churchToday();
  const day = (n: number) => new Date(Date.parse(today) + n * 86_400_000).toISOString().slice(0, 10);
  for (const [kind, col] of [['slide', 'slide_theme_id'], ['bulletin', 'bulletin_template_id']] as const) {
    const { data } = await call('canon_save_template', { kind, name: { en: 'In use' } });
    const change = () => call('canon_save_template', { kind, id: data.id, name: { en: 'Changed' } });
    svc.createService({ date: day(-7), [col]: data.id } as never);
    assert.equal((await change()).bad, false);
    const next = svc.createService({ date: day(0), [col]: data.id } as never).service;
    assert.match((await change()).error, new RegExp(`service on ${day(0)} uses`));
    D.run(`UPDATE services SET ${col} = NULL WHERE id = ?`, next.id);
    const order = svc.templates.insert({ name: { en: 'Evening order' }, description: {}, items: [] } as never);
    D.run(`UPDATE templates SET ${col} = ? WHERE id = ?`, data.id, order.id);
    assert.match((await change()).error, /service template uses/);
    D.run(`UPDATE templates SET ${col} = NULL WHERE id = ?`, order.id);
    assert.equal((await change()).bad, false);
  }
});

test('a deleted template’s id, given again to the church’s own, is not the assistant’s', async () => {
  const { data } = await call('canon_save_template', { kind: 'slide', name: { en: 'Soon gone' } });
  P.setThemeHidden(data.id, true);
  P.deleteTheme(data.id);
  const theirs = P.createTheme({ name: { en: 'The church’s' } });
  assert.equal(theirs.id, data.id, 'SQLite gives the id again');
  assert.match((await call('canon_save_template', { kind: 'slide', id: theirs.id, name: { en: 'x' } })).error, /someone at the church/);
});

test('a setting Canon can’t use is named, and nothing is saved', async () => {
  const n = slideCount();
  const say = async (settings: Json, kind = 'slide') => (await call('canon_save_template', { kind, name: { en: 'Bad' }, settings })).error;
  assert.match(await say({ bg: 'navy' }), /"bg" can't be "navy"/);
  assert.match(await say({ colour: '#000000' }), /"colour" is not a setting/);
  assert.match(await say({ scale: 9 }), /"scale" can't be 9/);
  assert.match(await say({ font_latin: 'x; } body { display:none' }), /font/i);
  assert.match(await say({ bg_image: 'abc' }), /"bg_image" is not a setting/);
  assert.match(await say({ css: '.slide{}' }), /"css" is not a setting/);
  assert.equal(slideCount(), n);
  const b = P.listTemplates().length;
  assert.match(await say({ paper: 'a3' }, 'bulletin'), /"paper" can't be "a3"/);
  assert.match(await say({ sections: { roster: false } }, 'bulletin'), /"sections" is not a setting/);
  assert.match(await say({ print: { hymns: 'title' } }, 'bulletin'), /"print\.hymns" is not a setting/);
  assert.match(await say({ page_layout: [{ type: 'order' }, { type: 'advert' }] }, 'bulletin'), /"advert" is not a section type/);
  assert.match(await say({ page_layout: [{ type: 'order' }, { type: 'blocks', blocks: [999] }] }, 'bulletin'), /no QR code, picture or note 999/);
  assert.match(await say({ page_layout: [{ type: 'cover' }] }, 'bulletin'), /needs the "order" section/);
  assert.match(await say({ page_layout: [{ type: 'order' }, { type: 'order' }] }, 'bulletin'), /prints once/);
  assert.equal(P.listTemplates().length, b);
  assert.match((await call('canon_save_template', { kind: 'slide' })).error, /needs a name/);
});

test('the tool follows the Templates switch and a read-only connection', async () => {
  for (const [level, scopes] of [['off', undefined], ['read', undefined], ['write', ['canon:read']]] as const) {
    const x = await connect(level, scopes as never);
    const names = (await x.c.listTools()).tools.map((t) => t.name);
    assert.ok(!names.includes('canon_save_template'), level);
    assert.equal(names.includes('canon_get_templates'), level !== 'off');
    await x.c.close();
  }
  await (await connect('write')).c.close();
});

test('the skill: declared, listed with digests that match, and read file by file', async () => {
  assert.deepEqual((c.getServerCapabilities() as Json).extensions, { 'io.modelcontextprotocol/skills': {} });
  const any = z.any() as never;
  const list = await c.request({ method: 'skills/list' } as never, any) as Json;
  assert.equal(list.skills.length, 1);
  const s = list.skills[0];
  // the last part of the path is the skill's name
  assert.equal(s.uri, `skill://${s.frontmatter.name}/SKILL.md`);
  assert.deepEqual(s.resources.map((r: Json) => r.uri.split('/').slice(3).join('/')), ['SKILL.md', 'references/jianpu.md', 'references/playbooks.md', 'references/tools.md']);
  for (const r of s.resources) {
    const got = (await c.readResource({ uri: r.uri })).contents[0] as Json;
    const bytes = Buffer.from(got.text, 'utf8');
    assert.equal(bytes.length, r.size);
    assert.equal(`sha256:${crypto.createHash('sha256').update(bytes).digest('hex')}`, r.digest);
  }
  const one = await c.request({ method: 'skills/get', params: { uri: s.uri } } as never, any) as Json;
  assert.deepEqual(one.skill, s);
  await assert.rejects(c.request({ method: 'skills/get', params: { uri: 'skill://nope/SKILL.md' } } as never, any), (e: Json) => e.code === -32602);
  assert.match(c.getInstructions()!, new RegExp(`Load the skill ${s.frontmatter.name} first`), 'and named first of all (0.25.2)');
});
