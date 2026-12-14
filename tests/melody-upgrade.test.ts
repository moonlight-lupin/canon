// 0.21.6: Canon draws melodies with jpFun 1.4.0 (0.8.0 before). Three things changed in jpFun that would have moved a
// church's melodies: a held beat (-) takes a word, @br(2) is a space and not two lines, and * _ ^ style the words. The
// melodies written before are turned into today's notation, once: every melody in a database from before (migration
// 45 marks them), and those in an older Canon's library file. Each word stays under the note it was under. Fictional
// melodies.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'canon-melody-upgrade-'));
process.env.CANON_DB = path.join(tmp, 'canon.db');

const jp = await import('jpfun');
const up = await import('../server/lib/jianpu-upgrade.ts');
const { runJianpu } = await import('../shared/jianpu-prep.ts');
const mel = await import('../server/repo/melodies.ts');
const lib = await import('../server/repo/library.ts');
const { upgradeMelodies } = await import('../server/repo/melody-upgrade.ts');
const { exportLibrary, importLibrary } = await import('../server/repo/library-file.ts');
const { MIGRATIONS } = await import('../server/migrations.ts');
const { applyMigrations, db, get, run, all } = await import('../server/db.ts');
const { openDb } = await import('../server/lib/sqlite.ts');
const { asSystem } = await import('../server/lib/actor.ts');

after(() => {
  try {
    db.close();
  } catch { /* ignore */ }
  fs.rmSync(tmp, { recursive: true, force: true });
});

const B = '@1(G4)\n@meter(4, 4)\n';
const turn = (s: string) => up.upgradeMelodySource(jp as never, s);
const newSong = (title: string) => lib.songs.insert({ title: { en: title }, stanzas: [], category: 'hymn', public_domain: true, tags: [], refrain_after_each: false } as never);
const notation = (songId: number) => get<{ notation: number }>('SELECT notation FROM song_melodies WHERE song_id = ?', songId)?.notation;

test('a held beat gets {} in every line of words, where words come after it', () => {
  // English with hyphens, Chinese without spaces, a rest and a slur that already have their {}
  const old = `${B}N: { 3 - 2 - | 1 0 7, - | 6, 2 1 7, | 1 - - - || }\nL(1): A- men, A- {} men, A- {} {} {} men.\nL(2): 阿们，阿{}们，阿{}{}{}们。`;
  assert.deepEqual(turn(old), {
    text: `${B}N: { 3 - 2 - | 1 0 7, - | 6, 2 1 7, | 1 - - - || }\nL(1): A- {} men, {} A- {} men, {} A- {} {} {} men.\nL(2): 阿{}们，{}阿{}们，{}阿{}{}{}们。`,
    held: true,
  });
  // as jpFun 1.x reads it: nothing under a held beat, nothing left over
  assert.deepEqual(runJianpu(jp as never, turn(old).text, { draw: false }).problems.map((p) => p.code), []);
  assert.equal(runJianpu(jp as never, old, { draw: false }).problems.filter((p) => p.code === 'C_WORDS_UNDER_HELD').length, 2, 'unturned, both lines of words sit under held beats');
  // a held beat over a bar line and a new line; a tie; quavers and dots
  assert.equal(turn(`${B}N: { 1/ 1/ 2. 3/ 5@a | 5@b - 3 - | @br() - 2 1 - || } @tie(a, b)\nL: one two three four five {} six seven eight`).text,
    `${B}N: { 1/ 1/ 2. 3/ 5@a | 5@b - 3 - | @br() - 2 1 - || } @tie(a, b)\nL: one two three four five {} {} six {} {} seven eight`);
  // two parts, each with its own words
  assert.equal(turn(`${B}N: 1 - 3 4 |\nL: a b c\nN: 5 6 - 1 |\nL: e f g`).text, `${B}N: 1 - 3 4 |\nL: a {} b c\nN: 5 6 - 1 |\nL: e f {} g`);
  // nothing to do: no held beats, held beats only at the end, or no words
  for (const same of [`${B}N: { 1 2 3 4 | 5 6 7 1' | }\nL: a b c d e f g h`, `${B}N: { 1 2 3 4 | 5 - - - | }\nL: a b c d e`, `${B}N: { 1 - 2 - | 3 - - - | }`]) assert.equal(turn(same).text, same);
  // words there were no notes for (they were not shown) don't stop the rest
  assert.equal(turn(`${B}N: { 1 - 2 - | }\nL: a b c d`).text, `${B}N: { 1 - 2 - | }\nL: a {} b c d`);
});

test('@br(2) becomes @br() @br(); @pagebreak() becomes @page(); * _ ^ in the words keep being printed', () => {
  assert.equal(up.upgradeBreaks(`${B}N: { 1 2 | @br(2) 3 4 | @br(1) 5 6 | @br(0) 7 1' | @br() 1 2 | @pb() 3 4 | @pagebreak(justify=false) 5 | @pb(false) 6 }\nL: a @br(2) b`),
    `${B}N: { 1 2 | @br() @br() 3 4 | @br() 5 6 |  7 1' | @br() 1 2 | @page() 3 4 | @page(justify=false) 5 | @page(justify=false) 6 }\nL: a @br(2) b`);
  // a size is today's notation already: left alone
  assert.equal(up.upgradeBreaks(`${B}N: { 1 | @br(1.5em) 2 }`), `${B}N: { 1 | @br(1.5em) 2 }`);
  assert.equal(up.upgradeWordMarks(`${B}N: { 1 2 3 4 | @text("a_b") }\nL(1): a_b c*d e^f \\_g\nL: plain`), `${B}N: { 1 2 3 4 | @text("a_b") }\nL(1): a\\_b c\\*d e\\^f \\_g\nL: plain`);
  // together, and drawn: two lines of music with a line between, the marks as typed
  const r = runJianpu(jp as never, turn(`${B}N: { 1 - 2 3 | @br(2) 5 - - - | }\nL: Lo* hear_ us ^now`).text, { draw: true });
  assert.deepEqual(r.problems.map((p) => p.code), []);
  assert.equal(r.lineCount, 3);
  for (const word of ['Lo*', 'hear_', 'us', '^now']) assert.ok(r.svgs[0].includes(`>${word}<`), word);
});

test('a melody jpFun can’t read is kept, with its line breaks turned', () => {
  assert.deepEqual(turn(`@meter(4)\nN: { 1 - 2 | @br(2) 3 }\nL: a b c`), { text: `@meter(4)\nN: { 1 - 2 | @br() @br() 3 }\nL: a b c`, held: false });
});

test('a database from before: every melody is marked, turned once on the next start, and the change is logged by Canon', async () => {
  // migration 45 marks the melodies that were there
  const d = openDb(path.join(tmp, 'before.db'));
  applyMigrations(d, MIGRATIONS.length - 1);
  d.exec(`INSERT INTO songs (title) VALUES ('{"en":"An Older Tune"}')`);
  d.prepare('INSERT INTO song_melodies (song_id, source) VALUES (1, ?)').run(`${B}N: 1 - 2 |\nL: a b`);
  applyMigrations(d);
  assert.deepEqual({ ...(d.prepare('SELECT notation FROM song_melodies').get() as object) }, { notation: 0 });
  d.close();

  const old = `${B}N: { 5 - 3 1 | @br(2) 2 - - - || }\nL: Lord, hear our prayer.`;
  const typed = `${B}N: { 5 - 3 1 | 2 - - - || }\nL: Lord, {} hear our prayer.`;
  const [a, b, c, e] = ['From Before', 'Typed Today', 'Unreadable', 'Changed Meanwhile'].map((t) => newSong(t).id);
  mel.setMelody(a, old, { written_for_old_jpfun: true });
  mel.setMelody(b, typed);
  mel.setMelody(c, `@meter(4)\nN: { 1 - 2 }\nL: a b`, { written_for_old_jpfun: true });
  mel.setMelody(e, old, { written_for_old_jpfun: true });
  assert.deepEqual([a, b, c, e].map(notation), [0, 1, 0, 0]);
  // a musician saves while the old ones are being turned: theirs is kept
  const turning = asSystem(upgradeMelodies);
  mel.setMelody(e, typed);
  assert.deepEqual(await turning, { changed: 1, kept: 1 });
  assert.equal(mel.melodyFor(a), `${B}N: { 5 - 3 1 | @br() @br() 2 - - - || }\nL: Lord, {} hear our prayer.`);
  assert.equal(mel.melodyFor(b), typed);
  assert.equal(mel.melodyFor(c), `@meter(4)\nN: { 1 - 2 }\nL: a b`, 'kept as written');
  assert.equal(mel.melodyFor(e), typed);
  assert.deepEqual([a, b, c, e].map(notation), [1, 1, 1, 1]);
  const log = all<{ user_name: string; via: string; summary: string; changes: string }>('SELECT user_name, via, summary, changes FROM change_log WHERE entity = ? AND entity_id = ?', 'songs', a);
  assert.equal(log.length, 1);
  assert.equal(log[0].user_name, 'Canon');
  assert.match(log[0].summary, /jpFun 1\.x/);
  assert.match(log[0].changes, /@br\(2\)/, 'the melody as it was is in the change log');
  // once: the next start changes nothing (turning twice would add {} twice)
  assert.deepEqual(await asSystem(upgradeMelodies), { changed: 0, kept: 0 });
  assert.equal(mel.melodyFor(a), `${B}N: { 5 - 3 1 | @br() @br() 2 - - - || }\nL: Lord, {} hear our prayer.`);
  // a melody saved again is today's
  run('UPDATE song_melodies SET notation = 0 WHERE song_id = ?', b);
  mel.setMelody(b, `${typed}\n% checked`);
  assert.equal(notation(b), 1);
});

test('a library file from an older Canon: its melodies are turned; one from this Canon is not', async () => {
  const song = newSong('A Carried Tune');
  const typed = `${B}N: { 5 - 3 1 | 2 - - - || }\nL: Lord, {} hear our prayer.`;
  mel.setMelody(song.id, typed);
  const read = (buf: Buffer) => JSON.parse(zlib.gunzipSync(buf).toString('utf8')) as { melody_notation?: number; songs: { title: { en?: string }; melody?: string }[] };
  const file = read(exportLibrary());
  assert.equal(file.melody_notation, 2);
  // this Canon's file: as typed
  mel.setMelody(song.id, '');
  importLibrary(exportLibraryOf(file));
  assert.equal(notation(song.id), 1);
  assert.deepEqual(await upgradeMelodies(), { changed: 0, kept: 0 });
  assert.equal(mel.melodyFor(song.id), typed);
  // an older Canon's file (no melody_notation), with the melody as it was written then
  mel.setMelody(song.id, '');
  const older = { ...file, songs: file.songs.map((s) => (s.title.en === 'A Carried Tune' ? { ...s, melody: `${B}N: { 5 - 3 1 | 2 - - - || }\nL: Lord, hear our prayer.` } : s)) };
  delete older.melody_notation;
  assert.equal(importLibrary(exportLibraryOf(older)).songs.melodies_added, 1);
  assert.equal(notation(song.id), 0);
  assert.deepEqual(await upgradeMelodies(), { changed: 1, kept: 0 });
  assert.equal(mel.melodyFor(song.id), typed);
});

function exportLibraryOf(file: unknown): Buffer {
  return zlib.gzipSync(Buffer.from(JSON.stringify(file)));
}
