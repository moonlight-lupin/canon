// 0.25.6: who wrote the words and the music stand at the upper right of a printed melody, beside its key, as in Chinese
// hymnals. Nothing may be lost or printed twice: what isn't beside the key prints below, as before. Slides don't show
// them. Fictional songs and names.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'canon-melody-credits-'));
process.env.CANON_DB = path.join(tmp, 'canon.db');
const { songCredits } = await import('../shared/output-labels.ts');
const { normaliseBulletinOptions } = await import('../shared/presentation.ts');
const { melodyImage, setChineseFontForTests } = await import('../server/lib/jianpu-image.ts');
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

const NOTES = "N: { 1 2 3 4 | @br() 5 6 7 1' || }\nL(1): Morn- ing comes, we sing to God now";
const KEYED = `@1(G4)\n@meter(4, 4)\n${NOTES}`;
const song = { author: 'A. Fictional', composer: 'B. Example', tune: 'TEST TUNE', meter: 'L.M.' };

test('the credits, in the bulletin’s first language', () => {
  assert.deepEqual(songCredits(song, ['en', 'zh']), { names: ['Words: A. Fictional', 'Music: B. Example'], all: 'Words: A. Fictional · Music: B. Example · Tune: TEST TUNE (L.M.)' });
  assert.deepEqual(songCredits(song, ['zh', 'en']), { names: ['词 A. Fictional', '曲 B. Example'], all: '词 A. Fictional · 曲 B. Example · 曲调 TEST TUNE (L.M.)' });
  assert.deepEqual(songCredits({ ...song, author: ' ', tune: null }, ['en']), { names: ['Music: B. Example'], all: 'Music: B. Example' });
  assert.deepEqual(songCredits({ author: null, composer: null, tune: null, meter: 'L.M.' }, ['en']), { names: [], all: '' });
});

const texts = (svg: string) => [...svg.matchAll(/<text x="([\d.]+)" y="([\d.]+)"[^>]*>([^<]*)</g)].map((m) => ({ x: +m[1], y: +m[2], t: m[3] }));

test('beside the key: at the right, above the first line of notes, inside the picture; the notes stay where they were', async () => {
  setChineseFontForTests(true);
  const plain = (await melodyImage(KEYED, {}))!;
  assert.equal(plain.creditsPlaced, false);
  const credits = ['Words: A. <Fictional> & Co', '曲 某人'];
  const pic = (await melodyImage(KEYED, { credits }))!;
  assert.equal(pic.creditsPlaced, true);
  assert.deepEqual([pic.width, pic.height], [plain.width, plain.height]);
  const all = texts(pic.svg);
  const mine = all.filter((x) => /Fictional|某人/.test(x.t));
  assert.deepEqual(mine.map((x) => x.t), ['Words: A. &lt;Fictional&gt; &amp; Co', '曲 某人'], 'names are text, never markup');
  assert.deepEqual(all.filter((x) => !mine.includes(x)), texts(plain.svg));
  const key = all.find((x) => x.t.startsWith('1='))!;
  const top = Number(/viewBox="[\d.]+ ([\d.]+)/.exec(pic.svg)![1]);
  const firstNote = Math.min(...all.filter((x) => x.t === '1' || x.t === '2').map((x) => x.y));
  for (const x of mine) assert.ok(x.x > key.x + 400 && x.y > top + 12 && x.y < firstNote - 16, JSON.stringify([x, top, firstNote]));
  // a wider page (Word) too
  assert.equal((await melodyImage(KEYED, { credits }, { pageWidth: 900 }))!.creditsPlaced, true);
});

test('not beside the key when there is no room or no key line: the bulletin prints them below then', async () => {
  const placed = async (source: string, credits: string[]) => (await melodyImage(source, { credits }))!.creditsPlaced;
  setChineseFontForTests(true);
  assert.equal(await placed(KEYED, []), false);
  assert.equal(await placed(KEYED, [`Words: ${'A very long name, '.repeat(8)}`, 'Music: B']), false);
  assert.equal(await placed(NOTES, ['Words: A']), false, 'no key and no time signature');
  assert.equal(await placed(`H.title: "My own heading"\n${KEYED}`, ['Words: A']).catch(() => false), false, 'its own heading');
  // a server without a Chinese font would draw empty boxes
  setChineseFontForTests(false);
  assert.equal(await placed(KEYED, ['词 某人']), false);
  assert.equal(await placed(KEYED, ['Words: A']), true);
  setChineseFontForTests(true);
});

/** The Word file: the text of the document, and its melody pictures as drawn. */
async function word(r: Parameters<typeof serviceDocx>[0]) {
  const b = await serviceDocx(r);
  let text = '';
  let svg = '';
  for (let i = 0; (i = b.indexOf('PK\x01\x02', i, 'latin1')) >= 0; i += 46) {
    const n = b.readUInt16LE(i + 28);
    const name = b.toString('utf8', i + 46, i + 46 + n);
    if (name !== 'word/document.xml' && !name.endsWith('.svg')) continue;
    const at = b.readUInt32LE(i + 42);
    const from = at + 30 + b.readUInt16LE(at + 26) + b.readUInt16LE(at + 28);
    const raw = b.subarray(from, from + b.readUInt32LE(i + 20));
    const s = (b.readUInt16LE(i + 10) ? zlib.inflateRawSync(raw) : raw).toString('utf8');
    if (name.endsWith('.svg')) svg += s;
    else text = s.replace(/<[^>]+>/g, '|');
  }
  return { text, svg };
}

test('Word: each name prints once — beside the key, or below; the tune stays below', async () => {
  const saved = lib.songs.insert({ title: { en: 'A Test Hymn' }, stanzas: [{ label: '1', text: { en: 'Morning comes, we sing to God now' } }], ...song, category: 'hymn', public_domain: true, tags: [], refrain_after_each: false } as never);
  const s = svc.createService({ date: '2031-08-10' }).service;
  svc.addItem(s.id, { kind: 'song', ref_id: saved.id });
  const make = (source: string, o: object = {}) => {
    mel.setMelody(saved.id, source);
    const r = renderService(s.id);
    r.languages = ['en'];
    return word({ ...r, bulletin: { ...r.bulletin, options: normaliseBulletinOptions({ ...r.bulletin!.options, ...o }) } } as never);
  };
  for (const o of [{}, { melody_words_below: true }, { page_layout: [{ type: 'order' }, { type: 'full_texts' }] }]) {
    const beside = await make(KEYED, o);
    assert.match(beside.svg, /Words: A\. Fictional[\s\S]*Music: B\. Example/);
    assert.doesNotMatch(beside.text, /Fictional|B\. Example/, JSON.stringify(o));
    assert.match(beside.text, /Tune: TEST TUNE \(L\.M\.\)/);
  }
  for (const [source, o] of [[NOTES, {}], [KEYED, { show_melodies: false }]] as const) {
    const below = await make(source, o);
    assert.doesNotMatch(below.svg, /Fictional/);
    assert.match(below.text, /Words: A\. Fictional · Music: B\. Example · Tune: TEST TUNE \(L\.M\.\)/);
  }
});
