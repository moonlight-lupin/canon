// 0.23.0: disaster recovery through S3-type storage. The office's Canon sends its backup; the office computer is then
// lost with everything on it. A new computer gets an empty Canon, connects to the same storage, copies the backup back
// and restores it with the recovery key — over the same web requests as the Settings page. Each computer is a separate
// process with its own data folder; the storage is a stand-in (tests/fixtures/fake-s3.ts). Fictional data.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { BUCKET, KEY, fakeS3 } from './fixtures/fake-s3.ts';

const root = path.resolve(import.meta.dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'canon-s3-recovery-'));
const store = await fakeS3();
after(async () => {
  await store.close();
  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
});

/** Run code in a Canon of its own (this process goes on answering as the storage), and its last line as JSON. */
function canon(dir: string, code: string): Promise<Record<string, unknown>> {
  const env = { ...process.env, CANON_DB: path.join(dir, 'data', 'canon.db'), CANON_ENCRYPT: '1', CANON_KEY_PROTECT: 'file', CANON_LOG: 'off', NODE_TEST_CONTEXT: '' };
  // from a file, not -e: the worker thread that opens a backup takes over this process's options
  fs.mkdirSync(dir, { recursive: true });
  const script = path.join(dir, 'run.mjs');
  fs.writeFileSync(script, code.replaceAll("import('./", `import('${pathToFileURL(root).href}/`));
  return new Promise((resolve, reject) => {
    const p = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', script], { cwd: root, env });
    let out = '';
    let err = '';
    p.stdout.on('data', (d) => { out += d; });
    p.stderr.on('data', (d) => { err += d; });
    p.on('close', (status) => {
      if (status !== 0) return reject(new Error(err + out));
      resolve(JSON.parse(out.trim().split('\n').pop()!));
    });
  });
}
const START = (dir: string) => `
const { seed } = await import('./server/seed/index.ts');
await seed();
const S = await import('./server/repo/settings.ts');
S.updateSettings({ backup: { ...S.getSettings().backup, dir: ${JSON.stringify(path.join(dir, 'backups'))}, auto: 'off' } });
const D = await import('./server/db.ts');
const B = await import('./server/repo/backups.ts');
const s3 = await import('./server/lib/s3.ts');
await s3.connectS3(${JSON.stringify({ endpoint: store.url, region: '', bucket: BUCKET, folder: 'canon', access_key_id: KEY.id, secret_access_key: KEY.secret })});`;

test('a backup sent to the storage restores onto an empty Canon on another computer, with its archived year', async () => {
  const office = path.join(tmp, 'office');
  const made = await canon(office, `${START(office)}
D.run("INSERT INTO people (first_name, last_name) VALUES ('Ruth', 'Fictional-Bucket')");
const svc = await import('./server/repo/services.ts');
const R = await import('./server/repo/records.ts');
const { asActor } = await import('./server/lib/actor.ts');
const s = svc.createService({ date: '2015-06-07' }).service;
asActor({ user_id: null, user_name: 'Test', via: 'web' }, () => R.saveRecord(s.id, { attendance: 27 }, { name: 'Test', admin: true, money: true }));
(await import('./server/repo/archive.ts')).runArchive(false, 5);
const recovery = (await import('./server/lib/keys.ts')).makeRecoveryKey().key;
const b = B.createBackup();
await s3.syncToS3({ name: b.name, path: b.path }, () => undefined);
const tested = await B.testS3Restore();
const sent = s3.s3Status().last?.ok === true;
D.closeDb();
console.log(JSON.stringify({ recovery, sent, tested }));`);
  assert.equal(made.sent, true);
  assert.equal((made.tested as { archives: number }).archives, 1);
  const kept = [...store.files.values()].map((f) => f.data);
  assert.ok(kept.length && kept.every((d) => d.subarray(0, 9).toString() === 'CANONENC3' && !d.includes('Fictional-Bucket')), 'the storage sees nothing readable');
  // the office computer is lost: nothing of it is used from here on
  fs.rmSync(office, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });

  const fresh = path.join(tmp, 'new-computer');
  const back = await canon(fresh, `${START(fresh)}
let untested = '';
try { await B.testS3Restore(); } catch (e) { untested = e.message; }
const file = await B.copyFromS3((await s3.listS3Backups())[0].name);
let refused = '';
try { await B.restoreBackup(file); } catch (e) { refused = e.message; }
await B.restoreBackup(file, ${JSON.stringify(made.recovery)});
const A = await import('./server/repo/archive.ts');
const out = { untested, refused, last_name: D.get("SELECT last_name FROM people WHERE first_name = 'Ruth'")?.last_name ?? null, attendance: A.archivedRecords(2015)[0]?.attendance ?? null, connected: s3.s3Status().connected };
D.closeDb();
console.log(JSON.stringify(out));`);
  assert.match(String(back.untested), /recovery key/i);
  assert.match(String(back.refused), /recovery key/i);
  assert.deepEqual([back.last_name, back.attendance, back.connected], ['Fictional-Bucket', 27, true]);
});
