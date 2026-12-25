// Backups, restores, archiving and upgrades when something goes wrong (0.22.0 audit): a backup never stops everyone
// else; a failing one is said and tried again; a restore ends every sign-in but the administrator's; an archiving or
// an upgrade cut off on the way loses nothing; two Canons can't use one data folder. Fictional data.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';

const root = path.resolve(import.meta.dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'canon-safety-'));
process.env.CANON_DB = path.join(tmp, 'data', 'canon.db');
process.env.CANON_ENCRYPT = '1';
process.env.CANON_KEY_PROTECT = 'file';

const { createApp } = await import('../server/app.ts');
const { createUser } = await import('../server/auth.ts');
const { seed } = await import('../server/seed/index.ts');
const { updateSettings, getSettings, setMeta } = await import('../server/repo/settings.ts');
const D = await import('../server/db.ts');
const B = await import('../server/repo/backups.ts');
const A = await import('../server/repo/archive.ts');
const P = await import('../server/lib/permissions.ts');
const svc = await import('../server/repo/services.ts');
const R = await import('../server/repo/records.ts');
const { asActor } = await import('../server/lib/actor.ts');
const { openDb } = await import('../server/lib/sqlite.ts');
const { MIGRATIONS } = await import('../server/migrations.ts');

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
let server: Server;
let base = '';
let admin = { cookie: '', csrf: '' };
const backups = path.join(tmp, 'backups');
const useFolder = (dir: string, auto: 'off' | 'daily' = 'off') => updateSettings({ backup: { ...getSettings().backup, dir, auto } });

async function signIn(username: string) {
  const r = await fetch(`${base}/api/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password: 'correct-horse-7' }) });
  return { cookie: r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; '), csrf: ((await r.json()) as Json).csrf as string };
}
async function call(method: string, url: string, body?: unknown, who = admin) {
  const r = await fetch(`${base}/api${url}`, { method, headers: { 'Content-Type': 'application/json', Cookie: who.cookie, 'X-CSRF-Token': who.csrf }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, body: (await r.json().catch(() => null)) as Json };
}
const people = (last: string) => D.get<{ n: number }>('SELECT COUNT(*) AS n FROM people WHERE last_name = ?', last)!.n;

before(async () => {
  await seed();
  useFolder(backups);
  await createUser({ username: 'admin', display_name: 'Test admin', password: 'correct-horse-7', role: 'admin' });
  await createUser({ username: 'helper', display_name: 'Test helper', password: 'correct-horse-7', role: 'viewer' });
  D.run("INSERT INTO people (first_name, last_name) VALUES ('Lydia', 'Fictional-Safety')");
  server = createApp().listen(0, '127.0.0.1');
  server.keepAliveTimeout = 120_000;
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  admin = await signIn('admin');
});
after(() => {
  server.close();
  D.closeDb();
  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
});

test('a backup is written aside: Canon goes on meanwhile, asked twice it is one backup, and it restores', async () => {
  let turns = 0;
  const timer = setInterval(() => turns++, 1);
  const first = B.createBackupAside();
  const second = B.createBackupAside();
  const [a, b] = await Promise.all([first, second]);
  clearInterval(timer);
  assert.ok(turns > 3, `the main thread went on (${turns} turns)`);
  assert.equal(a.path, b.path);
  assert.deepEqual(fs.readdirSync(backups).filter((n) => n.endsWith('.tmp')), []);
  assert.deepEqual(fs.readdirSync(path.join(tmp, 'data')).filter((n) => n.startsWith('.')), [], 'no scratch files left');
  D.run("UPDATE people SET last_name = 'Changed' WHERE first_name = 'Lydia'");
  await B.restoreBackup(a.path);
  assert.equal(people('Fictional-Safety'), 1);
  admin = await signIn('admin');
});

test('a backup damaged on the disk is refused, and nothing changes', async () => {
  const b = B.createBackup();
  const bytes = fs.readFileSync(b.path);
  bytes[bytes.length - 5000] ^= 0xff;
  fs.writeFileSync(b.path, bytes);
  await assert.rejects(B.restoreBackup(b.path), /damaged/);
  fs.writeFileSync(b.path, bytes.subarray(0, bytes.length - 4096));
  await assert.rejects(B.restoreBackup(b.path), /damaged/);
  assert.equal(people('Fictional-Safety'), 1);
  assert.equal((await call('GET', '/me')).status, 200, 'still signed in');
  fs.rmSync(b.path);
});

test('automatic backups that fail are recorded, shown to administrators only, tried again later and later, and cleared by the next good one', async () => {
  const blocked = path.join(tmp, 'a-file');
  fs.writeFileSync(blocked, 'not a folder');
  useFolder(path.join(blocked, 'backups'), 'daily');
  setMeta('last_backup_at', '2026-01-01T00:00:00.000Z');
  assert.equal(B.backupTrouble().backup, null);
  await B.automaticBackup(() => undefined);
  const one = B.backupFailure()!;
  assert.equal(one.count, 1);
  assert.ok(Date.parse(B.nextDue()!) > Date.now() + 20 * 60_000, 'not tried again at once');
  await B.automaticBackup(() => undefined);
  assert.equal(B.backupFailure()!.count, 1, 'not due yet');
  setMeta('backup_failure', JSON.stringify({ ...one, at: '2026-01-02T00:00:00.000Z', since: '2026-01-02T00:00:00.000Z' }));
  await B.automaticBackup(() => undefined);
  assert.equal(B.backupFailure()!.count, 2);
  assert.equal(B.backupFailure()!.since, '2026-01-02T00:00:00.000Z', 'since the first failure');
  assert.ok((await call('GET', '/backups/trouble')).body.backup.error);
  assert.equal((await call('GET', '/backups/trouble', undefined, await signIn('helper'))).status, 403);
  useFolder(backups, 'daily');
  assert.equal((await call('POST', '/backups')).status, 200);
  assert.equal((await call('GET', '/backups/trouble')).body.backup, null);
  useFolder(backups);
});

test('a restore ends sign-ins and AI connections that came with the backup, keeps the administrator’s, and forgets what was in memory', async () => {
  const helper = await signIn('helper');
  const helperId = D.get<{ id: number }>("SELECT id FROM users WHERE username = 'helper'")!.id;
  D.run("INSERT INTO oauth_clients (client_id, client_name, redirect_uris, created_at) VALUES ('test-client', 'Test assistant', '[]', 1)");
  const cols = (D.all<{ name: string; notnull: number; dflt_value: unknown; type: string; pk: number }>('PRAGMA table_info(oauth_tokens)')).filter((c) => c.notnull && c.dflt_value === null && !(c.pk && c.type === 'INTEGER'));
  D.run(`INSERT INTO oauth_tokens (${cols.map((c) => c.name).join(',')}) VALUES (${cols.map(() => '?').join(',')})`, ...cols.map((c) => (c.name === 'client_id' ? 'test-client' : c.name === 'user_id' ? helperId : c.type === 'INTEGER' ? 1 : c.name === 'token_type' ? 'access' : c.name)));
  const b = B.createBackup();
  // since then: the helper was signed out and the role changed
  D.run('DELETE FROM sessions WHERE user_id = ?', helperId);
  D.run("INSERT INTO access_roles (key, name) VALUES ('after-backup', '{}')");
  P.clearRoleCache();
  assert.ok(!P.roleDef('after-backup').unknown);
  const r = await call('POST', `/backups/${encodeURIComponent(b.name)}/restore`, {});
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal((await call('GET', '/me')).status, 200, 'the administrator who restored goes on');
  assert.equal((await call('GET', '/me', undefined, helper)).body?.user ?? null, null, 'the helper’s old sign-in is not back');
  assert.equal(D.get<{ n: number }>('SELECT COUNT(*) AS n FROM sessions')!.n, 1);
  assert.equal(D.get<{ n: number }>('SELECT COUNT(*) AS n FROM oauth_tokens')!.n, 0);
  assert.ok(P.roleDef('after-backup').unknown, 'roles are read again from the restored database');
});

test('archiving cut off between its two files loses nothing, and the next one finishes it without doubling anything', () => {
  const s = svc.createService({ date: '2015-06-07' }).service;
  asActor({ user_id: null, user_name: 'Test', via: 'web' }, () => R.saveRecord(s.id, { attendance: 27 }, { name: 'Test', admin: true, money: true }));
  D.run("INSERT INTO change_log (at, user_name, via, entity, entity_id, action, summary) VALUES ('2015-06-07 10:00:00', 'Test', 'web', 'services', ?, 'update', 'An old entry')", s.id);
  const live = () => D.get<{ n: number }>('SELECT COUNT(*) AS n FROM service_records WHERE service_id = ?', s.id)!.n;
  const oldLogs = () => D.get<{ n: number }>("SELECT COUNT(*) AS n FROM change_log WHERE at < '2016'")!.n;
  // Canon stops just as the year is about to leave the live database
  D.db.exec("CREATE TRIGGER stopped BEFORE DELETE ON service_records BEGIN SELECT RAISE(ABORT, 'stopped'); END");
  assert.throws(() => A.runArchive(false, 5), /stopped/);
  D.db.exec('DROP TRIGGER stopped');
  assert.equal(live(), 1, 'still in Canon');
  assert.equal(oldLogs(), 1);
  assert.equal(A.archivedRecords(2015).length, 1, 'and in the archive already');
  A.runArchive(false, 5);
  assert.equal(live(), 0);
  assert.equal(oldLogs(), 0);
  assert.equal(A.archivedRecords(2015).length, 1, 'once');
  assert.equal(A.archivedChanges(2015, {}).total, 1, 'the log entry once');
  // brought back: in Canon, no longer in the archive
  A.restoreArchivedRecord(2015, s.id);
  assert.equal(live(), 1);
  assert.equal(A.archivedRecords(2015).length, 0);
});

test('an archive file left empty by a first archiving cut off stops nothing, and the next archiving fills it', async () => {
  const s = svc.createService({ date: '2014-06-01' }).service;
  asActor({ user_id: null, user_name: 'Test', via: 'web' }, () => R.saveRecord(s.id, { attendance: 14 }, { name: 'Test', admin: true, money: true }));
  const empty = path.join(A.archiveDir(), 'canon-archive-2014.db');
  fs.mkdirSync(A.archiveDir(), { recursive: true });
  fs.writeFileSync(empty, '');
  assert.ok(!A.listArchives().some((a) => a.year === 2014));
  A.eraseVisitorContacts(24);
  A.syncArchiveIndex();
  const b = B.createBackup();
  await B.restoreBackup(b.path);
  fs.mkdirSync(A.archiveDir(), { recursive: true });
  fs.writeFileSync(empty, '');
  A.runArchive(false, 5);
  assert.equal(A.archivedRecords(2014).length, 1);
  assert.ok(A.listArchives().some((a) => a.year === 2014 && a.records === 1));
  admin = await signIn('admin');
});

test('a restore that can’t put the backup in place leaves the database as it was, open and in use', async () => {
  const b = B.createBackup();
  const n = people('Fictional-Safety');
  const real = fs.renameSync;
  fs.renameSync = ((from: string, to: string) => {
    if (to === process.env.CANON_DB) throw Object.assign(new Error('busy'), { code: 'EBUSY' });
    return real(from, to);
  }) as typeof fs.renameSync;
  try {
    await assert.rejects(B.restoreBackup(b.path), /busy/);
  } finally {
    fs.renameSync = real;
  }
  assert.ok(fs.existsSync(process.env.CANON_DB!), 'never without a database');
  assert.equal(people('Fictional-Safety'), n);
});

// ---------------------------------------------------------------- an upgrade that fails part of the way
const plainEnv = (file: string) => ({ ...process.env, CANON_DB: file, CANON_ENCRYPT: '0', NODE_TEST_CONTEXT: '' });
const startOn = (file: string) => spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', '--input-type=module', '-e', "await import('./server/db.ts')"], { cwd: root, env: plainEnv(file), encoding: 'utf8' });
/** A database from schema 8 in which a later upgrade step can't work (something is in its way). */
function stuckDatabase(file: string) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const d = openDb(file);
  D.applyMigrations(d, 8);
  d.exec("INSERT INTO people (first_name, last_name) VALUES ('Tobias', 'Fernleigh'); CREATE TABLE bk_funds (in_the_way TEXT)");
  d.close();
}

test('an upgrade that keeps failing never loses the copy made before it began', () => {
  const file = path.join(tmp, 'stuck', 'canon.db');
  stuckDatabase(file);
  const dir = path.join(tmp, 'stuck', 'pre-upgrade');
  const versions = () => fs.readdirSync(dir).filter((n) => n.endsWith('.db')).map((n) => Number(n.match(/^canon-v(\d+)/)![1]));
  for (let i = 0; i < 5; i++) {
    assert.notEqual(startOn(file).status, 0);
    // (copies are named by the second)
    for (const n of fs.readdirSync(dir).filter((x) => x.endsWith('.db') && !x.startsWith('canon-v8-'))) fs.renameSync(path.join(dir, n), path.join(dir, n.replace(/-\d{6}\.db$/, `-${100000 + i}.db`)));
  }
  assert.ok(versions().includes(8), `the database as it was is still there: ${versions()}`);
  assert.ok(versions().length <= 3, 'three copies in all');
  // what was in the way removed: the upgrade goes through and the mark is gone
  const d = openDb(file);
  d.exec('DROP TABLE bk_funds');
  d.close();
  const ok = startOn(file);
  assert.equal(ok.status, 0, ok.stderr);
  assert.ok(!fs.existsSync(path.join(dir, 'unfinished.json')));
});

test('a backup that can’t be brought up to date is refused before anything changes', async () => {
  const file = path.join(tmp, 'stuck-backup.db');
  stuckDatabase(file);
  await assert.rejects(B.restoreBackup(file));
  assert.equal(people('Fictional-Safety'), 1);
  assert.equal(D.get<{ user_version: number }>('PRAGMA user_version')!.user_version, MIGRATIONS.length);
});

test('an encrypted database without its key file says what to do', () => {
  const dir = path.join(tmp, 'no-keys');
  fs.mkdirSync(dir);
  D.db.pragma('wal_checkpoint(TRUNCATE)');
  fs.copyFileSync(process.env.CANON_DB!, path.join(dir, 'canon.db'));
  const env = { ...process.env, CANON_DB: path.join(dir, 'canon.db'), NODE_TEST_CONTEXT: '', CANON_LOG: 'off' };
  const start = () => spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', 'server/index.ts'], { cwd: root, env, encoding: 'utf8', timeout: 60_000 });
  const none = start();
  assert.notEqual(none.status, 0);
  assert.match(none.stderr, /key file \(keys\.json[\s\S]*restore-backup/);
  assert.ok(!fs.existsSync(path.join(dir, 'keys.json')), 'no new keys made over it');
  fs.writeFileSync(path.join(dir, 'keys.json'), '{"v":1,');
  const damaged = start();
  assert.notEqual(damaged.status, 0);
  assert.match(damaged.stderr, /keys\.json\) is damaged[\s\S]*restore-backup/);
});

test('one Canon per data folder: a second one is refused, and a killed one leaves nothing in the way', async () => {
  const env = { ...plainEnv(path.join(tmp, 'locked', 'canon.db')) };
  const code = (after: string) => ['--disable-warning=ExperimentalWarning', '--input-type=module', '-e', `const { holdDataFolder } = await import('./server/lib/data-lock.ts'); console.log(holdDataFolder());${after}`];
  const holder = spawn(process.execPath, code('setInterval(() => {}, 1000);'), { cwd: root, env, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise<void>((r) => holder.stdout.once('data', (d) => { assert.equal(String(d).trim(), 'true'); r(); }));
  const second = () => spawnSync(process.execPath, code(''), { cwd: root, env, encoding: 'utf8' }).stdout.trim();
  assert.equal(second(), 'false');
  const gone = new Promise((r) => holder.once('exit', r));
  holder.kill('SIGKILL');
  await gone;
  assert.equal(second(), 'true');
});
