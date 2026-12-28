// 0.21.3: melodies belong on the bulletin and the slides (the congregation sings from them), not on Sheet music (the
// pianist plays from the scans). Each stanza gets its own lines of words, in the output's languages; a stanza spread
// over several slides shares out its lines of music; the slide and bulletin templates can turn them off; the Word and
// PowerPoint downloads draw them on the server. Fictional data; the tune is the public-domain Doxology.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'canon-melody-outputs-'));
process.env.CANON_DB = path.join(tmp, 'canon.db');

const prep = await import('../shared/jianpu-prep.ts');
const { buildSlides, withMelodyWords } = await import('../shared/slide-model.ts');
const { normaliseThemeVars, DEFAULT_THEME_VARS } = await import('../shared/slide-theme.ts');
const { normaliseBulletinOptions } = await import('../shared/presentation.ts');
const lib = await import('../server/repo/library.ts');
const svc = await import('../server/repo/services.ts');
const mel = await import('../server/repo/melodies.ts');
const { renderService } = await import('../server/repo/render.ts');
const { servicePptx } = await import('../server/export/pptx.ts');
const { serviceDocx } = await import('../server/export/docx.ts');
const { SEED_MELODIES } = await import('../server/seed/melodies.ts');
const { db, run } = await import('../server/db.ts');

after(() => {
  try {
    db.close();
  } catch { /* ignore */ }
  fs.rmSync(tmp, { recursive: true, force: true });
});

const TWO_STANZAS = `@1(C4)
@meter(4, 4)
N: { 1 2 3 4 | @br() 5 - - - | }
L(1): first verse words now
L(2): sec- ond verse words
L(1): 第一节字
L: same for all here`;

test('a stanza gets its own lines of words, in the output’s languages; names can be taken off', () => {
  const one = prep.selectLyrics(TWO_STANZAS, { labels: ['1'], langs: ['en'] });
  assert.match(one, /L\(1\): first verse/);
  assert.doesNotMatch(one, /sec- ond|第一节/);
  assert.match(one, /L: same for all/, 'an unnamed line goes with every stanza');
  assert.match(prep.selectLyrics(TWO_STANZAS, { labels: ['1'], langs: ['zh'] }), /L\(1\): 第一节字/);
  assert.doesNotMatch(prep.selectLyrics(TWO_STANZAS, { labels: ['1'], langs: ['zh'] }), /first verse|same for all/);
  // on a slide the stanza number is already in the corner
  assert.match(prep.selectLyrics(TWO_STANZAS, { labels: ['2'], langs: ['en'], keepNames: false }), /^L: sec- ond verse words$/m);
  // a stanza with no lines of its own, in a language with none: the notes alone
  assert.doesNotMatch(prep.selectLyrics(TWO_STANZAS, { labels: ['3'], langs: ['ko'] }), /^\s*L/m);
  assert.equal(prep.selectLyrics(TWO_STANZAS), TWO_STANZAS, 'no selection: everything');
});

test('a long stanza over several slides shares out its lines of music, in order; the crop keeps whole lines', async () => {
  assert.deepEqual([0, 1, 2].map((p) => prep.partLines(5, p, 3)), [[0, 1], [1, 3], [3, 5]]);
  assert.deepEqual(prep.partLines(4, 0, 1), [0, 4]);
  assert.deepEqual([0, 1, 2, 3].map((p) => prep.partLines(2, p, 4)), [[0, 1], [0, 1], [1, 2], [1, 2]], 'more slides than lines: each slide still shows a line');
  const jp = await import('jpfun');
  const r = prep.runJianpu(jp as never, SEED_MELODIES.doxology, { draw: true });
  assert.equal(r.lines?.length, 4);
  for (let i = 1; i < 4; i++) assert.ok(r.lines![i].top > r.lines![i - 1].bottom, 'lines do not overlap');
  const half = prep.cropSvg(r.svgs[0], r.lines!, 2, 4);
  const [, top, , h] = /viewBox="([^"]+)"/.exec(half)![1].split(' ').map(Number);
  assert.ok(top > r.lines![1].bottom && top < r.lines![2].top, 'the cut falls between lines 2 and 3');
  assert.ok(top + h >= r.lines![3].bottom, 'the last line is whole');
  assert.match(prep.recolorSvg(half, '#f5f0e6'), /fill="#f5f0e6"/);
  assert.doesNotMatch(prep.recolorSvg(half, '#f5f0e6'), /fill="#000"/);
});

const newSong = (en: string, stanzas: { label: string; text: Record<string, string> }[]) =>
  lib.songs.insert({ title: { en }, stanzas, category: 'hymn', public_domain: true, tags: [], refrain_after_each: false } as never);

test('slides: every slide of a stanza carries the melody; the template can turn it off', () => {
  const long = Array.from({ length: 8 }, (_, i) => `line ${i + 1}`).join('\n');
  const song = newSong('A Long Test Hymn', [{ label: '1', text: { en: long } }, { label: '2', text: { en: 'short' } }]);
  mel.setMelody(song.id, TWO_STANZAS);
  const s = svc.createService({ date: '2031-07-13' }).service;
  svc.addItem(s.id, { kind: 'song', ref_id: song.id });
  const r = renderService(s.id);
  const melodies = mel.serviceMelodies(s.id);
  const slides = buildSlides(r, ['en'], { ...DEFAULT_THEME_VARS, max_lines_single: 3 }, melodies).filter((x) => x.type === 'lyrics');
  assert.deepEqual(slides.map((x) => x.melody && [x.melody.label, x.melody.part, x.melody.parts]), [['1', 0, 3], ['1', 1, 3], ['1', 2, 3], ['2', 0, 1]]);
  assert.ok(buildSlides(r, ['en'], { ...DEFAULT_THEME_VARS, show_melody: false }, melodies).every((x) => !x.melody), 'switched off');
  assert.ok(buildSlides(r, ['en'], DEFAULT_THEME_VARS).every((x) => !x.melody), 'no melodies given: as before');
});

// 0.21.6: the words are under the melody's notes already, so the slide doesn't show them a second time
test('slides: words under the melody’s notes are not repeated below it; with all of them there, the melody has the slide', () => {
  // which languages' words the melody carries for a stanza
  assert.deepEqual(prep.lyricLangs(TWO_STANZAS, '1', ['en', 'zh']), ['zh', 'en']);
  assert.deepEqual(prep.lyricLangs(TWO_STANZAS, '2', ['en', 'zh']), ['en']);
  assert.deepEqual(prep.lyricLangs(TWO_STANZAS, '3', ['en', 'zh']), [], 'an unnamed L: in a song of several stanzas is not that stanza’s words');
  assert.deepEqual(prep.lyricLangs('N: 1 2 |\nL: one two\nL: 一二', '1', ['zh', 'en'], true), ['zh', 'en'], 'a one-stanza song: its plain L: lines');
  assert.deepEqual(prep.lyricLangs(TWO_STANZAS, '1', ['en', 'ms']), ['en'], 'one line of words is one language’s');
  assert.deepEqual(prep.lyricLangs('N: 1 2 |\nL(1):', '1', ['en']), [], 'an empty line carries nothing');

  const song = newSong('A Two-Language Test Hymn', [
    { label: '1', text: { en: 'first verse words now', zh: '第一节字' } },
    { label: '2', text: { en: 'second verse words', zh: '第二节字' } },
    { label: '3', text: { en: 'third verse words', zh: '第三节字' } },
  ]);
  mel.setMelody(song.id, TWO_STANZAS);
  const s = svc.createService({ date: '2031-07-27' }).service;
  svc.addItem(s.id, { kind: 'song', ref_id: song.id });
  const slides = buildSlides(renderService(s.id), ['en', 'zh'], DEFAULT_THEME_VARS, mel.serviceMelodies(s.id)).filter((x) => x.type === 'lyrics');
  assert.deepEqual(slides.map((x) => x.melody?.words), [['zh', 'en'], ['en'], undefined]);
  // every language is kept in the slide, for when the melody can't be drawn
  assert.deepEqual(slides.map((x) => Object.keys(x.lines ?? {})), [['en', 'zh'], ['en', 'zh'], ['en', 'zh']]);
  // as shown: stanza 1 the melody alone, stanza 2 the melody with the Chinese below, stanza 3 both languages
  assert.deepEqual(slides.map((x) => Object.keys(withMelodyWords(x).lines ?? {})), [[], ['zh'], ['en', 'zh']]);
  assert.equal(withMelodyWords(slides[0]).lines, undefined);
  assert.equal(withMelodyWords(slides[2]), slides[2]);
});

test('templates from before 0.21.3 show melodies', () => {
  const { show_melody: _a, ...oldVars } = DEFAULT_THEME_VARS;
  assert.equal(normaliseThemeVars(oldVars).show_melody, true);
  assert.equal(normaliseThemeVars({ ...oldVars, show_melody: false }).show_melody, false);
  assert.equal(normaliseBulletinOptions({}).show_melodies, true);
  assert.equal(normaliseBulletinOptions({ show_melodies: false }).show_melodies, false);
});

test('the server finds fonts for the notes: a picture without them has only the bar lines', async () => {
  // resvg's own font search finds nothing on Linux (Docker included): without the font folders named, a download's
  // melody came out as bar lines and dots
  const { Resvg } = await import('@resvg/resvg-js');
  const { FONT_OPTIONS } = await import('../server/lib/jianpu-image.ts');
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="40"><text x="5" y="30" font-size="24" font-family="monospace">1 2 3</text></svg>';
  const px = new Resvg(svg, { font: FONT_OPTIONS, logLevel: 'off' }).render().pixels;
  let ink = 0;
  for (let i = 3; i < px.length; i += 4) if (px[i]) ink++;
  assert.ok(ink > 50, `the digits are drawn (${ink} pixels of ink)`);
});

// 0.21.8: on Linux outside Docker, Canon draws with the fonts the computer has: naming Noto CJK where it was missing
// left the numbers blank (seen on GitHub's Ubuntu 26.04, which has DejaVu, Lato, Liberation and Noto but no Noto CJK)
test('on Linux, melodies are drawn with the fonts the computer has', async () => {
  const { pickLinuxFonts, fontFilesIn } = await import('../server/lib/jianpu-image.ts');
  const at = (...names: string[]) => names.map((n) => `/usr/share/fonts/truetype/x/${n}`);
  // the Docker image
  assert.deepEqual(pickLinuxFonts(at('NotoSansCJK-Regular.ttc', 'DejaVuSans.ttf', 'DejaVuSansMono.ttf')), { sans: 'Noto Sans CJK SC', mono: 'DejaVu Sans Mono' });
  // GitHub's Ubuntu 26.04: no Chinese font
  assert.deepEqual(pickLinuxFonts(at('Lato-Regular.ttf', 'LiberationSans-Regular.ttf', 'LiberationMono-Regular.ttf', 'DejaVuSans.ttf', 'DejaVuSansMono.ttf', 'NotoSans-Regular.ttf')), { sans: 'DejaVu Sans', mono: 'DejaVu Sans Mono' });
  // other Chinese fonts; a computer with only one kind of font draws everything with it; none at all
  assert.deepEqual(pickLinuxFonts(at('wqy-microhei.ttc', 'LiberationMono-Regular.ttf')), { sans: 'WenQuanYi Micro Hei', mono: 'Liberation Mono' });
  assert.deepEqual(pickLinuxFonts(at('DejaVuSansMono.ttf')), { sans: 'DejaVu Sans Mono', mono: 'DejaVu Sans Mono' });
  assert.deepEqual(pickLinuxFonts(at('DejaVuSans-Bold.ttf', 'Lato-Regular.ttf')), { sans: null, mono: null });

  // on a Linux machine (CI): the fonts there, as if it had no Chinese font, draw the numbers
  if (process.platform !== 'linux') return;
  const { Resvg } = await import('@resvg/resvg-js');
  const files = fontFilesIn(['/usr/share/fonts', '/usr/local/share/fonts']);
  const picked = pickLinuxFonts(files.filter((f) => !/CJK|wqy|SourceHan|NotoSansSC|DroidSansFallback/i.test(f)));
  assert.ok(picked.sans && picked.mono, `fonts found in ${files.length} files`);
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="40"><text x="5" y="30" font-size="24" font-family="monospace">1 2 3</text></svg>';
  const px = new Resvg(svg, { font: { loadSystemFonts: true, fontDirs: ['/usr/share/fonts'], defaultFontFamily: picked.sans!, sansSerifFamily: picked.sans!, monospaceFamily: picked.mono! }, logLevel: 'off' }).render().pixels;
  let ink = 0;
  for (let i = 3; i < px.length; i += 4) if (px[i]) ink++;
  assert.ok(ink > 50, `the digits are drawn with ${picked.sans} / ${picked.mono} (${ink} pixels of ink)`);
});

// 0.21.9, from a review of 0.21.8: a melody on two pages lost its second in every picture
test('a melody on two pages: its pictures have every line and every word; the saved melody is unchanged', async () => {
  const { melodyImage } = await import('../server/lib/jianpu-image.ts');
  const TWO_PAGES = `@page()\n@1(C4)\n@meter(4, 4)\nN: { 1 2 3 4 | @page() 5 6 7 1' || }\nL: First score page here Sec- ond page now`;
  const jp = await import('jpfun');
  assert.equal(prep.runJianpu(jp as never, TWO_PAGES, { draw: true }).svgs.length, 2, 'jpFun draws two pages');
  assert.equal(prep.onePage(TWO_PAGES), `@page()\n@1(C4)\n@meter(4, 4)\nN: { 1 2 3 4 | @br() 5 6 7 1' || }\nL: First score page here Sec- ond page now`);
  // only in the notes; the first page setting before them stays, a second one goes
  assert.equal(prep.onePage(`@page(width=900)\n@page()\nN: { 1 2 }\nL: a @page() b`), `@page(width=900)\n\nN: { 1 2 }\nL: a @page() b`);
  const pic = (await melodyImage(TWO_PAGES, { langs: ['en'] }))!;
  assert.ok(pic, 'drawn');
  for (const w of ['>First<', '>Sec-<', '>now<']) assert.ok(pic.svg.includes(w), w);
  // shared out over two slides: the first line on one, the second on the other (a crop of the one page)
  const [a, b] = await Promise.all([0, 1].map((part) => melodyImage(TWO_PAGES, { langs: ['en'], part, parts: 2 })));
  const top = (svg: string) => Number(/viewBox="[\d.-]+ ([\d.-]+)/.exec(svg)![1]);
  assert.equal(top(a!.svg), top(pic.svg));
  assert.ok(top(b!.svg) > top(a!.svg) && Math.abs(top(b!.svg) + 6 - top(a!.svg) - a!.height) < 1, 'the second starts where the first ends (they share the 6-point gap)');
  assert.ok(a!.height < pic.height && b!.height < pic.height);
});

// 0.21.9, from a review of 0.21.8: a Linux server without a Chinese font drew Chinese words as boxes, and the slide
// dropped them as text because a picture was there
test('PowerPoint: words the server can’t draw stay on the slide as text, and out of the picture', async () => {
  const { melodyImage, setChineseFontForTests } = await import('../server/lib/jianpu-image.ts');
  const dox = newSong('A Bilingual Test Doxology', [{ label: '1', text: { en: 'Praise God, from whom all blessings flow', zh: '赞美真神万福之根' } }]);
  mel.setMelody(dox.id, SEED_MELODIES.doxology);
  const s = svc.createService({ date: '2031-08-03' }).service;
  svc.addItem(s.id, { kind: 'song', ref_id: dox.id });
  const r = renderService(s.id);
  const slideTexts = async () => {
    const pptx = unzip(await servicePptx(r, { langs: ['en', 'zh'] }));
    const xml = [...pptx.entries()].filter(([k]) => /^ppt\/slides\/slide\d+\.xml$/.test(k)).map(([, v]) => v.toString()).find((x) => x.includes('<p:pic>'));
    assert.ok(xml, 'the melody is on a slide');
    return xml!;
  };
  try {
    setChineseFontForTests(false);
    const latin = await slideTexts();
    assert.match(latin, /赞美真神万福之根/, 'the Chinese words stay as text');
    assert.doesNotMatch(latin, /Praise God/, 'the English words are under the notes: not twice');
    const pic = (await melodyImage(SEED_MELODIES.doxology, { labels: ['1'], langs: ['en', 'zh'] }))!;
    assert.ok(pic.svg.includes('>Praise<'));
    assert.doesNotMatch(pic.svg, /赞|美/, 'and are not drawn as boxes in the picture');
    setChineseFontForTests(true);
    const both = await slideTexts();
    assert.doesNotMatch(both, /赞美真神万福之根|Praise God/, 'with a Chinese font: both under the notes, once');
  } finally {
    setChineseFontForTests(process.platform === 'win32' || process.platform === 'darwin');
  }
});

/** The files in a .pptx / .docx (a zip), by name: just enough of a zip reader for a test. */
function unzip(buf: Buffer): Map<string, Buffer> {
  const out = new Map<string, Buffer>();
  let p = 0;
  while (buf.readUInt32LE(p) === 0x04034b50) {
    const method = buf.readUInt16LE(p + 8);
    let size = buf.readUInt32LE(p + 18);
    const nameLen = buf.readUInt16LE(p + 26);
    const extra = buf.readUInt16LE(p + 28);
    const name = buf.toString('utf8', p + 30, p + 30 + nameLen);
    const start = p + 30 + nameLen + extra;
    if (buf.readUInt16LE(p + 6) & 8) {
      // sizes after the data: find the next header
      let q = start;
      while (q < buf.length - 4 && buf.readUInt32LE(q) !== 0x04034b50 && buf.readUInt32LE(q) !== 0x02014b50) q++;
      size = q - start - (buf.readUInt32LE(q - 16) === 0x08074b50 ? 16 : 12);
    }
    const data = buf.subarray(start, start + size);
    out.set(name, method === 8 ? zlib.inflateRawSync(data) : Buffer.from(data));
    p = start + size;
    while (p < buf.length - 4 && buf.readUInt32LE(p) !== 0x04034b50 && buf.readUInt32LE(p) !== 0x02014b50) p++;
    if (buf.readUInt32LE(p) !== 0x04034b50) break;
  }
  return out;
}

test('downloads: PowerPoint and Word draw the melody on the server; a template can turn it off; a bad melody is skipped', async () => {
  const dox = newSong('A Test Doxology', [{ label: '1', text: { en: 'Praise God, from whom all blessings flow' } }]);
  const plain = newSong('A Hymn With No Melody', [{ label: '1', text: { en: 'Words only' } }]);
  const bad = newSong('A Hymn With A Bad Melody', [{ label: '1', text: { en: 'Never drawn' } }]);
  mel.setMelody(dox.id, SEED_MELODIES.doxology);
  // as if saved before the limits existed: never drawn, never a failure
  run('INSERT INTO song_melodies (song_id, source) VALUES (?, ?)', bad.id, '@1(G4)\n@meter(4, 4)\nN: { 1 2 3 4 | @br(1000000) 5 | }');
  const s = svc.createService({ date: '2031-07-20' }).service;
  for (const id of [dox.id, plain.id, bad.id]) svc.addItem(s.id, { kind: 'song', ref_id: id });
  const r = renderService(s.id);

  const pptx = unzip(await servicePptx(r));
  const media = [...pptx.keys()].filter((k) => k.startsWith('ppt/media/') && k.endsWith('.png'));
  assert.equal(media.length, 1, 'one picture: the Doxology’s stanza');
  assert.equal(pptx.get(media[0])!.subarray(1, 4).toString(), 'PNG');
  const slideXml = [...pptx.entries()].filter(([k]) => /^ppt\/slides\/slide\d+\.xml$/.test(k)).map(([, v]) => v.toString());
  assert.equal(slideXml.filter((x) => x.includes('<p:pic>')).length, 1);
  const withPic = slideXml.find((x) => x.includes('<p:pic>'))!;
  assert.match(withPic, /A Test Doxology/, 'on the Doxology’s slide');
  assert.doesNotMatch(withPic, /Praise God/, 'its words are under the notes: not a second time (0.21.6)');
  assert.ok(slideXml.some((x) => x.includes('Never drawn')), 'a melody that can’t be drawn: the words as before');

  const docx = unzip(await serviceDocx(r));
  const svgs = [...docx.keys()].filter((k) => k.startsWith('word/media/') && k.endsWith('.svg'));
  const pngs = [...docx.keys()].filter((k) => k.startsWith('word/media/') && k.endsWith('.png'));
  assert.equal(svgs.length, 1);
  assert.equal(pngs.length, 1, 'with a PNG for older Word');
  assert.match(docx.get('word/document.xml')!.toString(), /svgBlip/);

  const off = unzip(await serviceDocx({ ...r, bulletin: { ...r.bulletin, options: { ...r.bulletin.options, show_melodies: false } } }));
  assert.equal([...off.keys()].filter((k) => k.startsWith('word/media/') && /\.(svg|png)$/.test(k)).length, 0, 'switched off: no melody');
});
