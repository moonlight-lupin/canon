// 0.25.5: the bulletin doesn't print a song's words a second time when they are under its melody's notes, unless the
// template asks for it. Nothing may be lost: what isn't under the notes, and the song's credits, still print. Fictional
// songs; the Doxology is public domain.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'canon-bulletin-words-'));
process.env.CANON_DB = path.join(tmp, 'canon.db');
const { stanzasNotUnder } = await import('../shared/jianpu-prep.ts');
const { normaliseBulletinOptions } = await import('../shared/presentation.ts');
const { setChineseFontForTests } = await import('../server/lib/jianpu-image.ts');
const lib = await import('../server/repo/library.ts');
const svc = await import('../server/repo/services.ts');
const mel = await import('../server/repo/melodies.ts');
const { renderService } = await import('../server/repo/render.ts');
const { serviceDocx } = await import('../server/export/docx.ts');
const { db } = await import('../server/db.ts');
after(() => {
  try {
    db.close();
  } catch { /* ignore */ }
  fs.rmSync(tmp, { recursive: true, force: true });
});

const N = "@1(C4)\n@meter(4, 4)\nN: { 1 2 3 4 | @br() 5 6 7 1' || }\n";
const S = (label: string, en: string, zh?: string) => ({ label, text: { en, ...(zh ? { zh } : {}) } });
const one = S('1', 'Morning comes,\nwe sing to God now', '早晨来到我们歌唱');
const two = S('2', 'Evening comes, we pray to God now', '黄昏来到我们祷告');
const R = S('R', 'Glory be to God on high, a-men');
const left = (source: string, stanzas: { label: string; text: Record<string, string> }[], only = false, drawn?: (l: string) => boolean) =>
  stanzasNotUnder(N + source, stanzas, ['en', 'zh'], { only, drawn }).map((s) => `${s.label}:${Object.keys(s.text).join('+')}`);
const L1 = 'L(1): Morn- ing comes, we sing to God now';

test('which words are left to print below a melody', () => {
  assert.deepEqual(left(`${L1}\nL(1): 早晨来到我们歌唱`, [one]), [], 'all of them are under the notes');
  assert.deepEqual(left(L1, [one]), ['1:zh'], 'the other language');
  assert.deepEqual(left(`${L1}\nL(1): 早晨来到我们歌唱`, [one, two]), ['2:en+zh'], 'the other stanzas');
  // a refrain sung after each stanza: once below, not a cue for each time
  assert.deepEqual(left(`${L1}\nL(1): 早晨来到我们歌唱`, [one, R, two, R]), ['R:en', '2:en+zh']);
  // a plain L: is the stanza's words only in a song of one stanza
  assert.deepEqual(left('L: Morn- ing comes, we sing to God now', [one], true), ['1:zh']);
  assert.deepEqual(left('L: Morn- ing comes, we sing to God now', [one, two]), ['1:en+zh', '2:en+zh']);
  // no words under the notes: everything, just as it was
  assert.deepEqual(left('', [one, R, two, R]), ['1:en+zh', 'R:en', '2:en+zh', 'R:en']);
  // a melody of the first line only, or words this computer couldn't draw: they still print
  assert.deepEqual(left('L(1): Morn- ing comes,', [one]), ['1:en+zh']);
  assert.deepEqual(left(`${L1}\nL(1): 早晨来到我们歌唱`, [one], false, (l) => l !== 'zh'), ['1:zh']);
});

test('the template’s tick box is off unless ticked, in templates from before too', () => {
  assert.equal(normaliseBulletinOptions({}).melody_words_below, false);
  assert.equal(normaliseBulletinOptions({ melody_words_below: true }).melody_words_below, true);
  assert.equal(normaliseBulletinOptions({}, { ...normaliseBulletinOptions({}), melody_words_below: true }).melody_words_below, true);
});

/** The text of the Word file's document. */
async function words(r: Parameters<typeof serviceDocx>[0]) {
  const b = await serviceDocx(r);
  for (let i = 0; (i = b.indexOf('PK\x01\x02', i, 'latin1')) >= 0; i += 46) {
    const n = b.readUInt16LE(i + 28);
    if (b.toString('utf8', i + 46, i + 46 + n) !== 'word/document.xml') continue;
    const at = b.readUInt32LE(i + 42);
    const from = at + 30 + b.readUInt16LE(at + 26) + b.readUInt16LE(at + 28);
    const xml = zlib.inflateRawSync(b.subarray(from, from + b.readUInt32LE(i + 20))).toString('utf8');
    return { text: xml.replace(/<[^>]+>/g, '|'), pictures: (xml.match(/<w:drawing>/g) ?? []).length };
  }
  throw new Error('no document.xml');
}

test('Word: words under the notes print once; the tick box, a template without melodies and a long line of words print them all; credits stay', async () => {
  setChineseFontForTests(true);
  const song = lib.songs.insert({ title: { en: 'A Test Hymn' }, stanzas: [one, two], author: 'A. Fictional', tune: 'TEST TUNE', category: 'hymn', public_domain: true, tags: [], refrain_after_each: false } as never);
  const s = svc.createService({ date: '2031-08-03' }).service;
  svc.addItem(s.id, { kind: 'song', ref_id: song.id });
  const make = (source: string, o: object = {}) => {
    mel.setMelody(song.id, N + source);
    const r = renderService(s.id);
    r.languages = ['en', 'zh'];
    return words({ ...r, bulletin: { ...r.bulletin, options: normaliseBulletinOptions({ ...r.bulletin!.options, ...o }) } } as never);
  };
  const both = `${L1}\nL(1): 早晨来到我们歌唱`;
  const some = await make(both);
  assert.equal(some.pictures, 1);
  assert.doesNotMatch(some.text, /we sing to God|早晨来到/);
  assert.match(some.text, /Evening comes/);
  const all = `${both}\nL(2): Eve- ning comes, we pray to God now\nL(2): 黄昏来到我们祷告`;
  const none = await make(all);
  assert.doesNotMatch(none.text, /Evening comes|we sing to God|黄昏来到/);
  assert.match(none.text, /Tune: TEST TUNE/, 'the credits still print (the names beside the key: melody-credits.test.ts)');
  for (const [why, r] of [['ticked', await make(all, { melody_words_below: true })], ['no melodies', await make(all, { show_melodies: false })],
    ['more words than notes', await make(`${all} 多出的字`)]] as const) for (const w of [/we sing to God/, /Evening comes/, /早晨来到/, /黄昏来到/]) assert.match(r.text, w, why);
  // words gathered in their own section: the melody stays there, under the song's title
  const apart = await make(all, { page_layout: [{ type: 'order' }, { type: 'page_break' }, { type: 'full_texts' }] });
  assert.equal(apart.pictures, 1);
  assert.ok(apart.text.lastIndexOf('A Test Hymn') > apart.text.indexOf('A Test Hymn'), 'a title in the words section');
});
