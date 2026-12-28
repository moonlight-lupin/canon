// 0.25.5: the key and the time signature stand on a line of their own above the notes, so every line of music starts at
// the same place. Canon does it when it draws: the melody as saved is not changed. Fictional melodies; the Doxology is
// public domain.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const jp = await import('jpfun');
const prep = await import('../shared/jianpu-prep.ts');
const { SEED_MELODIES } = await import('../server/seed/melodies.ts');

const NOTES = 'N: { 1 2 3 4 | @br() 5 6 7 1\' || }\nL: a b c d e f g h';
/** What stands on each drawn line (jpFun's own lines, a header counted), from left to right. */
function drawn(source: string): string[][] {
  let layout: any;
  const spy = { ...jp, compileScore: (s: string, o: object) => { const r = (jp as any).compileScore(s, o); layout = r.layout; return r; } };
  prep.runJianpu(spy as never, source, { draw: false });
  const out: string[][] = [];
  for (const o of layout.hosts) {
    // (the header has a space between its signs)
    const name = o.node?.ast?.constructor.def?.name[0];
    if (o.box?.w !== 0 && name !== 'text') (out[layout.lineOf(o.node)] ??= []).push(name);
  }
  return out;
}
const run = (s: string) => prep.runJianpu(jp as never, s, { draw: true });
const signs = (line: string[]) => line.filter((n) => ['key', 'meter', 'tempo'].includes(n));

test('the key and the time signature are drawn on their own line above the notes', () => {
  for (const [what, source, header] of [
    ['as Canon’s guide writes it', `@1(G4)\n@meter(4, 4)\n${NOTES}`, ['key', 'meter']],
    ['the key alone', `@1(G4)\n${NOTES}`, ['key']],
    ['the time alone', `@meter(4, 4)\n${NOTES}`, ['meter']],
    ['the long name, and a tempo', `@key(Bb4) @meter(4, 4) @tempo(90)\n${NOTES}`, ['key', 'meter', 'tempo']],
    ['after a comment, the page and the size', `% @meter(3, 4) was wrong\n@page(width=900)\n@set(fontsize=20)\n@1(G4) % in G\n@meter(4, 4)\n${NOTES}`, ['key', 'meter']],
    ['inside the notes', `N: {\n  @1(G4) @meter(4, 4)\n  1 2 3 4 | @br() 5 6 7 1' || }`, ['key', 'meter']],
    ['one outside, one inside', `@1(G4)\nN: { @meter(4, 4) 1 2 3 4 | @br() 5 6 7 1' || }`, ['key', 'meter']],
    ['no N:', `@1(G4) @meter(4, 4) 1 2 3 4 | @br() 5 6 7 1' ||`, ['key', 'meter']],
    ['two parts', `@1(G4)\n@meter(4, 4)\nN(S): { 1 2 3 4 | @br() 5 6 7 1' || }\nN(A): { 1 2 3 4 | @br() 5 6 7 1' || }`, ['key', 'meter']],
    ['already on a line of their own', `@1(G4)\n@meter(4, 4)\n\n${NOTES}`, ['key', 'meter']],
    ['a comment line before the notes (an empty line to jpFun)', `@1(G4)\n@meter(4, 4)\n% the tune\n${NOTES}`, ['key', 'meter']],
    ['a blank line, then the size', `@1(G4)\n@meter(4, 4)\n\n@set(fontsize=20)\n${NOTES}`, ['key', 'meter']],
    ['the size after the key', `@1(G4)\n@meter(4, 4)\n@set(fontsize=20)\n${NOTES}`, ['key', 'meter']],
    ['Windows line ends', `@1(G4)\r\n@meter(4, 4)\r\n${NOTES.replaceAll('\n', '\r\n')}`, ['key', 'meter']],
    ['already followed by @br()', `@1(G4) @meter(4, 4) @br()\n${NOTES}`, ['key', 'meter']],
  ] as const) {
    const lines = drawn(source);
    assert.deepEqual(lines[0], header, `${what}: the header, nothing else on its line`);
    assert.equal(lines.length, 3, `${what}: the header and two lines of music`);
    assert.deepEqual(signs(lines[1]), [], what);
    assert.equal(run(source).problems.filter((p) => p.error).length, 0, what);
  }
});

test('the key and the time signature don’t touch, and the words stay under their notes', () => {
  const places = (source: string) => {
    let layout: any;
    prep.runJianpu({ ...jp, compileScore: (s: string, o: object) => { const r = (jp as any).compileScore(s, o); layout = r.layout; return r; } } as never, source, { draw: false });
    const x = (name: string) => layout.hosts.find((o: any) => o.node?.ast?.constructor.def?.name[0] === name).box;
    return x('meter').x - (x('key').x + x('key').w);
  };
  for (const source of [`@1(G4)\n@meter(4, 4)\n${NOTES}`, `@1(G4)\n@meter(4, 4)\n\n${NOTES}`, `N: { @1(G4) @meter(4, 4) 1 2 3 4 | @br() 5 6 7 1' || }\nL: a b c d e f g h`]) {
    assert.ok(places(source) > 8, source);
    // eight words for eight notes: none taken by the header, none left over
    assert.deepEqual(run(source).problems, []);
    for (const w of ['a', 'h']) assert.ok(run(source).svgs[0].includes(`>${w}<`), w);
    assert.equal(run(source.replace(' h', '')).svgs[0].match(/>g</g)?.length, 1);
  }
  // one word too many is still noticed, inside the braces too
  assert.deepEqual(run(`N: { @1(G4) @meter(4, 4) 1 2 3 4 | }\nL: a b c d e`).problems.map((p) => p.code), ['C_WORDS_LEFT_OVER']);
});

test('a change of key or time further on stays where it happens; a melody with its own header is left alone', () => {
  const change = drawn(`@1(G4)\n@meter(4, 4)\nN: { 1 2 3 4 | @br() @1(A4) @meter(3, 4) 5 6 7 || }`);
  assert.deepEqual(change.map(signs), [['key', 'meter'], [], ['key', 'meter']]);
  assert.equal(change.length, 3);
  for (const own of [`H.signature: 1=G 4/4\n\n${NOTES}`, `@head(left={{@1(G4) @meter(4, 4)}})\n\n${NOTES}`]) assert.equal(drawn(own).length, 3, 'one header, not two');
  assert.equal(drawn(`H.title: A Test Hymn\n@1(G4)\n${NOTES}`).length, 2, 'as jpFun draws it');
  // nothing to put in a header
  assert.equal(drawn(NOTES).length, 2);
});

test('the header is not counted as a line of music, and goes with the first one when a stanza is shared over slides', () => {
  const r = run(SEED_MELODIES.doxology);
  assert.equal(r.lineCount, 4);
  assert.equal(r.lines!.length, 4);
  const height = (from: number, to: number) => Number(/viewBox="([^"]+)"/.exec(prep.cropSvg(r.svgs[0], r.lines!, from, to))![1].split(' ')[3]);
  const first = height(0, 2);
  assert.ok(first > height(2, 4) && first < height(2, 4) * 1.5, 'two lines each: the first slide has the header besides');
  // a header the church typed itself counts no more than Canon's
  assert.equal(run(`@1(G4)\n@meter(4, 4)\n\n${NOTES}`).lineCount, 2);
  assert.equal(run(`H.signature: 1=G 4/4\n\n${NOTES}`).lineCount, 2);
});

test('pictures leave out the empty margin above and below, so the header makes the notes no smaller', () => {
  const r = run(SEED_MELODIES.doxology);
  const [, top, , h] = /viewBox="([^"]+)"/.exec(prep.cropSvg(r.svgs[0], r.lines!, 0, 4))![1].split(' ').map(Number);
  assert.ok(top > 0 && top <= r.lines![0].top - 5, 'nothing cut off above');
  assert.ok(top + h >= r.lines![3].bottom + 5, 'nor below');
  // 477 was this melody's height with the key in the first line
  assert.ok(h <= 480, `${h}`);
});

// a browser draws what lies outside an SVG's viewBox when the place it is shown in is taller (or wider) than the picture
test('a slide shows its own lines of music only, however tall the place for them', () => {
  const r = run(SEED_MELODIES.doxology);
  const half = prep.cropSvg(r.svgs[0], r.lines!, 0, 2);
  const clipped = prep.clipToView(half);
  const [x, y, w, h] = /viewBox="([^"]+)"/.exec(half)![1].split(' ');
  assert.equal(/viewBox="([^"]+)"/.exec(clipped)![1], `${x} ${y} ${w} ${h}`, 'the same picture');
  // everything is inside an inner <svg> of exactly that size, which clips
  assert.ok(clipped.includes(`<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="${x} ${y} ${w} ${h}">`));
  assert.equal(clipped.match(/<svg/g)!.length, 2);
  assert.ok(clipped.endsWith('</svg></svg>'));
});

test('problems still point at what was typed', () => {
  // no @br(): new lines of Canon's own as well; the short bar is the last
  const src = `@1(G4)\n@meter(4, 4)\nN: { ${'1 2 3 4 | '.repeat(8)}5 6 | 1 - - - || }\nL: one two`;
  const r = run(src);
  assert.equal(r.autoBreaks, 2, 'the header is not one of the new lines Canon reports');
  const short = r.problems.find((p) => p.code === 'W_METER_MISMATCH')!;
  assert.equal(short.line, 3);
  const plain = (jp as any).compileScore(src, {}).diagnostics.find((d: any) => d.code === 'W_METER_MISMATCH');
  assert.equal(short.column, plain.span.start - src.indexOf('N:') + 1);
  const key = run(`@meter(4, 4) @1(H9)\n${NOTES}`).problems.find((p) => p.code === 'W_KEY_TONALITY')!;
  assert.deepEqual([key.line, key.column], [1, 14]);
});
