// 0.21.0, from an adversarial test of the melody editor: Chinese-keyboard punctuation in the notes no longer turns into
// wrong notes, a melody that asks for too much is refused before jpFun (or saving) sees it and the server checks it in a
// thread of its own, a melody with no @br() gets a new line every 4 bars, and words left over are reported. Fictional
// melodies.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'canon-jianpu-prep-'));
process.env.CANON_DB = path.join(tmp, 'canon.db');

const jp = await import('jpfun');
const prep = await import('../shared/jianpu-prep.ts');
const { checkJianpu } = await import('../server/lib/jianpu-check.ts');
const mel = await import('../server/repo/melodies.ts');
const lib = await import('../server/repo/library.ts');
const { db } = await import('../server/db.ts');

before(() => {});
after(() => {
  try {
    db.close();
  } catch { /* ignore */ }
  fs.rmSync(tmp, { recursive: true, force: true });
});

const B = '@1(G4)\n@meter(4, 4)\n';
const run = (s: string) => prep.runJianpu(jp as never, s, { draw: false });
const codes = (s: string) => run(s).problems.map((p) => p.code);

test('Chinese-keyboard punctuation in the notes is read as notation — not in the words or quoted text', () => {
  const src = `${B}N： { 1 2 3 7， | ５ ６ 1’ 2 | 3 － — – ｜ @text("渐强，") 5 - - - | }\nL：赞美，真神 一 二 三 四 五 六 七 八 九`;
  const { text, changed } = prep.normalizeJianpu(src);
  assert.equal(text, `${B}N: { 1 2 3 7, | 5 6 1' 2 | 3 - - - | @text("渐强，") 5 - - - | }\nL:赞美，真神 一 二 三 四 五 六 七 八 九`);
  assert.deepEqual(changed.sort(), ['，', '’', '－', '—', '–', '｜', '：', '５', '６'].sort());
  // one character for one: positions in what was typed stay right
  assert.equal(text.length, src.length);
  // drawn as the notes meant: the octave dot and the held beats are there, so the bars are full
  assert.deepEqual(codes(src).filter((c) => c === 'W_METER_MISMATCH'), []);
});

test('a melody that asks for too much is refused at once, with the reason (it froze pages and ran Node out of memory)', () => {
  const cases: [string, string][] = [
    [`${B}N: { 1 2 3 4 | @br(1000000000) 5 | }`, 'C_NUMBER_TOO_LARGE'],
    [`${B}N: { @dot(1, n=100000) | }`, 'C_NUMBER_TOO_LARGE'],
    [`${B}N: { ${'1 2 3 4 | '.repeat(500)}}`, 'C_TOO_MANY_BARS'],
    [`${B}N: { 1 ${'- '.repeat(5000)}}`, 'C_TOO_MANY_HELD'],
    [`${B}N: ${'{'.repeat(60)}1${'}'.repeat(60)}`, 'C_TOO_DEEP'],
  ];
  for (const [src, code] of cases) {
    const t0 = performance.now();
    const r = run(src);
    assert.ok(performance.now() - t0 < 500, `${code} is quick`);
    assert.equal(r.problems[0]?.code, code, src.slice(0, 60));
    assert.equal(r.problems.length, 1, 'one problem for one mistake');
    assert.ok(r.problems[0].error);
  }
  // ordinary values are fine
  assert.deepEqual(codes(`${B}@tempo(96)\nN: { 1 2 3 4 | @br(1.5em) 5 - - - | }`), []);
});

// 0.21.6 (jpFun 1.x): the number in @br() is the space above the next line; it was a count of lines
test('@br(2), the old way to skip a line, now squeezes the lines together: Canon says so', () => {
  const r = run(`${B}N: { 1 2 3 4 | @br(2) 5 - - - | @br() 1 2 3 4 | @br(30) 5 - - - | @br(1.5em) 1 - - - | }`);
  assert.deepEqual(r.problems.map((p) => [p.code, p.error, p.vars?.value, p.line]), [['C_BR_NUMBER', false, '2', 3]]);
  assert.equal(r.lineCount, 5);
  // not in the words, not in quoted text
  assert.deepEqual(codes(`${B}N: { 1 2 3 4 | @text("@br(2)") 5 6 7 1' | }\nL: a b c d @br(2) e f g`).filter((c) => c === 'C_BR_NUMBER'), []);
});

test('no @br(): a new line every 4 bars, never where a held note carries on, and positions still point at what was typed', () => {
  const twelve = `${B}N: { ${'1 2 3 4 | '.repeat(12)}}`;
  const r = run(twelve);
  assert.equal(r.autoBreaks, 2);
  assert.equal(r.lineCount, 3);
  assert.equal(r.problems[0].code, 'C_AUTO_BREAKS');
  // a held note over the bar line: the break waits for the next bar
  const held = prep.autoBreak(`${B}N: { 1 2 3 4 | 1 2 3 4 | 1 2 3 4 | 5 - - - | - - 1 2 | 1 2 3 4 | 1 2 3 4 | 1 2 3 4 | }`);
  assert.equal(held.at.length, 1);
  assert.match(held.text, /- - 1 2 \| @br\(\)/);
  // short melodies, melodies with @br() and several parts are left alone
  assert.equal(prep.autoBreak(`${B}N: { 1 2 3 4 | 5 - - - | }`).at.length, 0);
  assert.equal(prep.autoBreak(`${B}N: { ${'1 2 3 4 | '.repeat(4)}@br() ${'1 2 3 4 | '.repeat(8)}}`).at.length, 0);
  // a mistake after the added @br(): reported where it was typed
  const late = `${B}N: { ${'1 2 3 4 | '.repeat(8)}@metre(3) }`;
  const p = run(late).problems.find((x) => x.code === 'W_UNKNOWN_FUNCTION')!;
  assert.equal(late.split('\n')[p.line - 1].slice(p.column - 1, p.column + 5), '@metre');
});

test('words left over are reported at their L: line; a held syllable ({}) and a tie are not', () => {
  const src = `${B}N: { 1 2 3 4 | 5 - - - | }\nL: one two three four five {} {} {} six seven\nL: 一二三四五`;
  const left = run(src).problems.filter((p) => p.code === 'C_WORDS_LEFT_OVER');
  assert.equal(left.length, 1);
  assert.equal(left[0].line, 4);
  assert.deepEqual(left[0].vars, { count: '2', first: 'six' });
  assert.deepEqual(codes(`${B}N: { 1 2 3 4 | }\nL: a {} b c`), []);
  assert.deepEqual(codes(`${B}N: { 1 2 3 5@a | 5@b 4 3 2 | } @tie(a, b)\nL: a b c d e f g`), []);
});

// 0.21.1: the notation guide said rests take no word. They do, in jpFun 0.7.0 — and so does the second note of a tie.
// 0.21.6: from jpFun 1.x a held beat (-) takes a word too (it took none in 0.8.0; server/lib/jianpu-upgrade.ts adds {}
// to the melodies written before). If a jpFun upgrade changes where words go, this shows it: correct
// docs/JIANPU-NOTATION.md, wordsOffNotes — and melodies already saved need turning, as in 0.21.6.
test('jpFun gives a word to each note, rest (0), held beat (-) and tied note, but none to a whole-bar rest', () => {
  const under = (notes: string, words: string) => {
    const src = `${B}N: { ${notes} }\nL: ${words}`;
    const r = jp.compileScore(src, {}) as unknown as {
      layout: { hosts: { node: { ast?: { name?: string } }; box: { x: number }; ports: { lyric?: { x: number } } }[]; attachments: { kind?: string; regions?: { sourceSpan?: { start: number; end: number }; x: number; w: number }[] }[] };
    };
    const at = (x: number) => {
      const o = r.layout.hosts.find((n) => n.ports.lyric && Math.abs(n.box.x + n.ports.lyric.x - x) < 1);
      return o ? (o.node.ast instanceof jp.DashNode ? '-' : o.node.ast?.name) : undefined;
    };
    return r.layout.attachments.filter((a) => a.kind === 'lyrics').flatMap((a) => a.regions ?? []).map((g) => `${src.slice(g.sourceSpan!.start, g.sourceSpan!.end)}:${at(g.x + g.w / 2)}`).join(' ');
  };
  assert.equal(under('1 2 0 3 | 4 - - - |', 'a b c d e f g h'), 'a:1 b:2 c:0 d:3 e:4 f:- g:- h:-');
  assert.equal(under('1 2 0 3 | 4 - - 5 |', 'a b {} c d {} {} e'), 'a:1 b:2 c:3 d:4 e:5');
  assert.equal(under('1 Z 2 3 | @rest() | 4 - - - |', 'a b c d e'), 'a:1 b:0 c:2 d:3 e:4');
  assert.equal(under('1 2 3 5@a | 5@b 4 3 2 | @tie(a, b)', 'a b c d e f'), 'a:1 b:2 c:3 d:5 e:5 f:4');
  // 0.25.1: a slur in parentheses, the same
  assert.equal(under('(1 2) 3 (5 | 5) 4 3 2 |', 'a {} b c {} d'), 'a:1 b:3 c:5 d:4');
});

test('a word under a held beat is reported at its L: line, with the first one; {} for the held beat is not', () => {
  const src = `${B}N: { 1 - 2 3 | 4 - - 5 | @br() 6 - - - | }\nL: a {} b c d {} {} e f\nL: one two three four five six seven`;
  const p = run(src).problems.filter((x) => x.code === 'C_WORDS_UNDER_HELD');
  assert.equal(p.length, 1);
  assert.equal(p[0].line, 5);
  assert.equal(p[0].error, false, 'a warning: it can be meant');
  assert.deepEqual(p[0].vars, { count: '3', first: 'two' });
  // rests and held beats, each said once, in the order of the lines of words
  const both = run(`${B}N: { 1 - 0 3 | }\nL: a b c d\nL: 一{}{}二`).problems.filter((x) => x.code.startsWith('C_WORDS_UNDER'));
  assert.deepEqual(both.map((x) => [x.code, x.line, x.vars]), [['C_WORDS_UNDER_REST', 4, { count: '1', first: 'c' }], ['C_WORDS_UNDER_HELD', 4, { count: '1', first: 'b' }]]);
  // a word spread over its held beats by the writer ({word@}) is meant
  assert.deepEqual(codes(`${B}N: { 1 - 2 - | }\nL: {long@} {word@}`), []);
});

test('a word under a rest is reported at its L: line, with the first one; {} for the rest is not', () => {
  const src = `${B}N: { 1 2 0 3 | 4 0 5 0 | 6 - - - | }\nL: a {} {} b c {} d {} e\nL: one two three four five six seven`;
  const p = run(src).problems.filter((x) => x.code === 'C_WORDS_UNDER_REST');
  assert.equal(p.length, 1);
  assert.equal(p[0].line, 5);
  assert.deepEqual(p[0].vars, { count: '2', first: 'three' });
  assert.deepEqual(codes(`${B}N: { 1 2 0 3 | 4 0 5 0 | 6 - - - | }\nL: a b {} c d {} e {} f\nL: 一二{}三四{}五{}六`), []);
  // punctuation hangs to the side of a word: still found, and a word before a rest is not mistaken for one under it
  const said = `${B}N: { 1/ 1/ 2 0 0 | 3 3 2 0 | 1 - - - || }\nL: Hear us, Lord; {} hear, our prayer; {} Lord.\nL: 主垂听，{}{}听祷告，{}“主”。！`;
  assert.deepEqual(run(said).problems.filter((x) => x.code === 'C_WORDS_UNDER_REST').map((x) => [x.line, x.vars]), [[4, { count: '2', first: 'hear,' }]]);
  // over a new line of music: the first in the music, from the line it is on
  const two = `${B}N: { 1 2 3 4 | @br() 5 0 6 7 | }\nL: a b c d e f g h`;
  assert.deepEqual(run(two).problems.filter((x) => x.code === 'C_WORDS_UNDER_REST').map((x) => x.vars), [{ count: '1', first: 'f' }]);
  // several parts: left alone (which words went where can't be told)
  assert.deepEqual(codes(`${B}N: 1 0 3 4 |\nL: a b c d\nN: 5 6 0 1 |\nL: a b c d`).filter((c) => c === 'C_WORDS_UNDER_REST'), []);
});

test('the server checks in a thread of its own: a melody that takes too long ends the thread, not Canon', async () => {
  const quick = await checkJianpu(`${B}N: { 1 2 3 7， | 5 - - - | }`);
  assert.equal(quick.ok, true);
  assert.deepEqual(quick.read_as_notation, ['，']);
  const refused = await checkJianpu(`${B}N: { 1 2 3 4 | @br(1000000) 5 | }`);
  assert.equal(refused.ok, false);
  assert.match(refused.problems[0].message, /far larger than a melody needs/);
  // the time limit: a thread that doesn't answer in time is ended, and the check says so
  const slow = await checkJianpu(`${B}N: { 1 2 3 4 | }`, { timeLimitMs: 1 });
  assert.equal(slow.ok, false);
  assert.equal(slow.problems[0].code, 'C_TOO_SLOW');
  // and Canon answers the next one normally
  assert.equal((await checkJianpu(`${B}N: { 1 2 3 4 | }`)).ok, true);
});

test('saving keeps Chinese-keyboard punctuation as notation and refuses what would freeze the pages that draw it', () => {
  const song = lib.songs.insert({ title: { en: 'A Typed Tune' }, stanzas: [], category: 'hymn', public_domain: true, tags: [], refrain_after_each: false } as never);
  assert.equal(mel.setMelody(song.id, `${B}N: { 1 2 3 7， | 5 － － － | }\nL: 一，二 三 四 五`), `${B}N: { 1 2 3 7, | 5 - - - | }\nL: 一，二 三 四 五`);
  assert.throws(() => mel.setMelody(song.id, `${B}N: { 1 2 3 4 | @br(100000) 5 | }`), /far larger than a melody needs/);
  assert.match(mel.melodyFor(song.id)!, /7, \|/, 'the melody saved before is kept');
});
