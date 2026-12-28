// 0.26.0: sheet music files sent by an AI assistant in tool calls: a file in parts, and replacing a scan. The repo and
// the parts store; the tools themselves are in oauth-mcp.test.ts. Made-up files only.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'canon-score-upload-'));
process.env.CANON_DB = path.join(tmp, 'canon.db');
const { db, all, get } = await import('../server/db.ts');
const sc = await import('../server/repo/scores.ts');
const lib = await import('../server/repo/library.ts');
const parts = await import('../server/lib/file-parts.ts');
const { asActor } = await import('../server/lib/actor.ts');
after(() => {
  try {
    db.close();
  } catch { /* ignore */ }
  fs.rmSync(tmp, { recursive: true, force: true });
});

const sha = (b: Buffer) => crypto.createHash('sha256').update(b).digest('hex');
const pdf = (n = 3000) => Buffer.concat([Buffer.from('%PDF-1.4\n'), crypto.randomBytes(n)]);
const newSong = (title: string) => lib.songs.insert({ title: { en: title }, stanzas: [], category: 'hymn', public_domain: true, tags: [], refrain_after_each: false } as never).id;
/** The base64 text of a file cut into n pieces. */
const cut = (b: Buffer, n: number) => {
  const t = b.toString('base64');
  const size = Math.ceil(t.length / n);
  return Array.from({ length: n }, (_, i) => t.slice(i * size, (i + 1) * size));
};
const HOUR = 3600_000;

test('a file in one piece', () => {
  const f = pdf();
  const r = parts.takeFile({ owner: 'one', sha256: sha(f), content: f.toString('base64') });
  assert.ok(r.data?.equals(f));
  // lines and capital letters in the sha256 are fine
  const lined = f.toString('base64').replace(/(.{76})/g, '$1\r\n');
  assert.ok(parts.takeFile({ owner: 'one', sha256: sha(f).toUpperCase(), content: lined }).data?.equals(f));
});

test('three parts: in order, out of order, one twice, and each encoded by itself', () => {
  const f = pdf(5000);
  const base = { sha256: sha(f), parts: 3 };
  for (const order of [[1, 2, 3], [1, 3, 2], [1, 2, 2, 1, 3]]) {
    const p = cut(f, 3);
    let id: string | undefined;
    for (const [i, n] of order.entries()) {
      const r = parts.takeFile({ owner: `o${order.join('')}`, ...base, part: n, content: p[n - 1], upload_id: n === 1 && !id ? undefined : id });
      if (i < order.length - 1) {
        assert.equal(r.data, undefined);
        id = r.upload_id;
      } else assert.ok(r.data?.equals(f), order.join());
    }
  }
  // cut as bytes, then encoded piece by piece (= signs in the middle)
  const pieces = [f.subarray(0, 1000), f.subarray(1000, 2003), f.subarray(2003)].map((x) => x.toString('base64'));
  assert.match(pieces[0], /=$/);
  const a = parts.takeFile({ owner: 'enc', ...base, part: 1, content: pieces[0] });
  parts.takeFile({ owner: 'enc', ...base, part: 2, content: pieces[1], upload_id: a.upload_id });
  assert.ok(parts.takeFile({ owner: 'enc', ...base, part: 3, content: pieces[2], upload_id: a.upload_id }).data?.equals(f));
});

test('part 1 sent again without its upload_id goes on with the same upload', () => {
  const f = pdf();
  const [one] = cut(f, 2);
  const a = parts.takeFile({ owner: 'again', sha256: sha(f), part: 1, parts: 2, content: one });
  const b = parts.takeFile({ owner: 'again', sha256: sha(f), part: 1, parts: 2, content: one });
  assert.equal(a.upload_id, b.upload_id);
  assert.deepEqual([a.missing, b.missing], [[2], [2]]);
});

test('refused in plain words: bad base64, a wrong sha256, part without parts, a later part without upload_id', () => {
  const f = pdf();
  const one = { owner: 'bad', sha256: sha(f) };
  const secret = 'NotBase64-SecretWords!';
  assert.throws(() => parts.takeFile({ ...one, content: secret }), (e: Error) => /isn’t base64/.test(e.message) && !e.message.includes('SecretWords'));
  assert.throws(() => parts.takeFile({ ...one, content: 'QUJD=QUJD' }), /isn’t base64/);
  assert.throws(() => parts.takeFile({ ...one, content: '' }), /empty/);
  assert.throws(() => parts.takeFile({ ...one, sha256: 'abc', content: f.toString('base64') }), /64 letters and digits/);
  assert.throws(() => parts.takeFile({ ...one, content: pdf().toString('base64') }), /arrived differs/);
  assert.throws(() => parts.takeFile({ ...one, content: 'QUJD', part: 1 }), /part and parts together/);
  assert.throws(() => parts.takeFile({ ...one, content: 'QUJD', part: 3, parts: 2 }), /part 3 of 2/);
  assert.throws(() => parts.takeFile({ ...one, content: 'QUJD', part: 2, parts: 2 }), /upload_id/);
  // a wrong sha256 at the last part: the upload is dropped
  const g = pdf();
  const [x, y] = cut(g, 2);
  const a = parts.takeFile({ owner: 'bad', sha256: sha(f), part: 1, parts: 2, content: x });
  const last = { owner: 'bad', sha256: sha(f), part: 2, parts: 2, content: y, upload_id: a.upload_id };
  assert.throws(() => parts.takeFile(last), /arrived differs/);
  assert.throws(() => parts.takeFile(last), /expired or isn’t/);
});

test('an upload_id belongs to its owner (user, tool, song) and file, and expires after an hour', () => {
  const f = pdf();
  const [x, y] = cut(f, 2);
  const now = Date.now();
  const a = parts.takeFile({ owner: 'mine', sha256: sha(f), part: 1, parts: 2, content: x }, now);
  const next = { owner: 'mine', sha256: sha(f), part: 2, parts: 2, content: y, upload_id: a.upload_id };
  assert.throws(() => parts.takeFile({ ...next, owner: 'theirs' }, now), /expired or isn’t/);
  assert.throws(() => parts.takeFile({ ...next, sha256: sha(pdf()) }, now), /expired or isn’t/);
  assert.throws(() => parts.takeFile({ ...next, parts: 3 }, now), /expired or isn’t/);
  assert.throws(() => parts.takeFile(next, now + HOUR + 1), /expired or isn’t/);
  // the tidy takes out what is over
  parts.takeFile({ owner: 'mine', sha256: sha(f), part: 1, parts: 2, content: x }, now);
  assert.ok(parts.pruneParts(now) === 0 && parts.pruneParts(now + HOUR + 1) >= 1);
  assert.equal(parts.pruneParts(now + HOUR + 1), 0);
});

test('over 10 MB is refused when the part that is too much arrives; so are too many unfinished uploads', () => {
  const big = 'A'.repeat(4 * 1024 * 1024); // 3 MB of zeros
  const s = 'a'.repeat(64);
  const id = parts.takeFile({ owner: 'big', user: 71, sha256: s, part: 1, parts: 9, content: big }).upload_id;
  for (const part of [2, 3]) parts.takeFile({ owner: 'big', user: 71, sha256: s, part, parts: 9, content: big, upload_id: id });
  assert.throws(() => parts.takeFile({ owner: 'big', user: 71, sha256: s, part: 4, parts: 9, content: big, upload_id: id }), /10 MB/);
  assert.throws(() => parts.takeFile({ owner: 'big1', user: 72, sha256: s, content: 'A'.repeat(14 * 1024 * 1024) }), /10 MB/);
  for (let i = 0; i < parts.MAX_UNFINISHED; i++) parts.takeFile({ owner: `many${i}`, user: 73, sha256: s, part: 1, parts: 2, content: 'QUJD' });
  assert.throws(() => parts.takeFile({ owner: 'many-more', user: 73, sha256: s, part: 1, parts: 2, content: 'QUJD' }), /unfinished uploads/);
  parts.takeFile({ owner: 'many-more', user: 74, sha256: s, part: 1, parts: 2, content: 'QUJD' }); // another user isn't held up
  parts.pruneParts(Date.now() + 2 * HOUR);
});

test('replacing keeps the place; the old file goes; a stale sha256, another song’s file or a file that isn’t a scan is refused', () => {
  const song = newSong('A Replaced Hymn');
  const files = [pdf(), pdf(), pdf()];
  for (const [i, data] of files.entries()) sc.addScore(song, { name: `p${i + 1}.pdf`, mime: '', data });
  // files that share a place (sort) keep their order too
  db.prepare('UPDATE song_scores SET sort = 0 WHERE song_id = ?').run(song);
  const old = sc.scoresFor(song)[1];
  const fresh = pdf();
  const names = () => sc.scoresFor(song).map((s) => s.name);
  assert.throws(() => sc.replaceScore(old.id, song, sha(files[0]), { name: 'x.pdf', data: fresh }), /changed since/);
  assert.throws(() => sc.replaceScore(old.id, newSong('Another Hymn'), sha(files[1]), { name: 'x.pdf', data: fresh }), /not one of this song’s/);
  assert.throws(() => sc.replaceScore(old.id, song, sha(files[1]), { name: 'x.pdf', data: Buffer.from('just text') }), /PDF files only/);
  assert.deepEqual(names(), ['p1.pdf', 'p2.pdf', 'p3.pdf']);

  const id = sc.replaceScore(old.id, song, sha(files[1]).toUpperCase(), { name: 'new: p2.pdf', data: fresh });
  assert.deepEqual(names(), ['p1.pdf', 'new_ p2.pdf', 'p3.pdf']);
  assert.ok(sc.scoreData(id).data.equals(fresh));
  assert.equal(get('SELECT 1 FROM song_scores WHERE id = ? AND name = ?', old.id, 'p2.pdf'), undefined);
  assert.equal(all('SELECT key FROM assets WHERE key LIKE ?', 'score-%').length, 3);
  assert.throws(() => sc.replaceScore(old.id, song, sha(files[1]), { name: 'x.pdf', data: pdf() }), /not there any more|changed since/);
});

test('when replacing fails half-way, the old scan is still there', () => {
  const song = newSong('A Kept Hymn');
  const f = pdf();
  sc.addScore(song, { name: 'keep.pdf', mime: '', data: f });
  const before = sc.scoresFor(song);
  db.exec("CREATE TEMP TRIGGER no_asset BEFORE INSERT ON main.assets BEGIN SELECT RAISE(ABORT, 'disk trouble'); END");
  try {
    assert.throws(() => sc.replaceScore(before[0].id, song, sha(f), { name: 'new.pdf', data: pdf() }), /disk trouble/);
  } finally {
    db.exec('DROP TRIGGER no_asset');
  }
  assert.deepEqual(sc.scoresFor(song), before);
  assert.ok(sc.scoreData(before[0].id).data.equals(f));
});

test('the change log says who added, replaced or removed a scan — never the file', async () => {
  const song = newSong('A Logged Hymn');
  const [a, b] = [pdf(), pdf()];
  await asActor({ user_id: null, user_name: 'Test Helper', via: 'mcp' } as never, () => {
    const [s] = sc.addScore(song, { name: 'a.pdf', mime: '', data: a });
    const id = sc.replaceScore(s.id, song, sha(a), { name: 'b.pdf', data: b });
    sc.removeScore(id);
  });
  const log = all<Record<string, string>>("SELECT * FROM change_log WHERE entity = 'song_scores' AND parent_entity = 'songs' AND parent_id = ? ORDER BY id", song);
  assert.deepEqual(log.map((l) => [l.action, l.user_name, l.via, l.name]), [['create', 'Test Helper', 'mcp', 'a.pdf'], ['update', 'Test Helper', 'mcp', 'b.pdf'], ['delete', 'Test Helper', 'mcp', 'b.pdf']]);
  const changes = JSON.parse(log[1].changes);
  assert.deepEqual([changes.name, changes.sha256], [['a.pdf', 'b.pdf'], [sha(a), sha(b)]]);
  assert.ok(!JSON.stringify(log).includes(a.toString('base64').slice(20, 60)));
});
