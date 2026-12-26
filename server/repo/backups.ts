// Database backups: on demand from Settings → Backups, automatically on a schedule, or `npm run backup`.
// A backup is a consistent copy made with SQLite's VACUUM INTO, safe while Canon is running.
import fs from 'node:fs';
import path from 'node:path';
import { applyMigrations, db, dbEncrypted, dbKey, migrate, reopenDb, run, schemaVersion } from '../db.ts';
import { openDb, rekeyDb, type Db } from '../lib/sqlite.ts';
import { backupKeyForRecovery, loadKeys } from '../lib/keys.ts';
import { resealTotpSecrets, sealTotpSecrets } from '../lib/secret-field.ts';
import { SCRATCH_RE, isBackupV2, isEncryptedBackupData, isPackage, scratch, unwrapBackupFile, unwrapPackage } from '../lib/backup-file.ts';
import { runBackupJob, runBackupJobAside, type BackupCheck, type BackupJob } from '../lib/backup-job.ts';
import { config } from '../config.ts';
import { logChange, pruneAudit, pruneChanges } from './changelog.ts';
import { asSystem } from '../lib/actor.ts';
import { pruneMemberViews, recordSizeSnapshot } from './security.ts';
import { archiveDir, copyArchivesTo, eraseVisitorContacts, syncArchiveIndex } from './archive.ts';
import { createAllMeetingsAhead } from './services.ts';
import { emailAdmins } from './account-notices.ts';
import { upgradeMelodies } from './melody-upgrade.ts';
import { pruneUploadLinks } from './scores.ts';
import { clearSettingsCache, deleteMeta, getMeta, getSettings, setMeta, updateSettings } from './settings.ts';
import { decryptFile, isEncrypted, keyForBackup } from '../lib/backup-crypto.ts';
import { driveFailure, syncToDrive } from '../lib/gdrive.ts';
import { downloadFromS3, listS3Backups, noteS3Test, S3Error, s3Failure, syncToS3 } from '../lib/s3.ts';

// (an automated test's backups go beside its own database, never into the church's folder)
export const DEFAULT_BACKUP_DIR = path.join(process.env.NODE_TEST_CONTEXT ? path.dirname(config.dbPath) : config.root, 'backups');
// .db.enc: encrypted — with the backup key of an encrypted Canon (lib/backup-file.ts), or (before 0.19.0) with the
// church's backup password (lib/backup-crypto.ts)
const NAME_RE = /^canon-\d{4}-\d{2}-\d{2}-\d{4}(-\d+|-upload\d*)?\.db(\.enc)?$/;

export interface BackupFile {
  name: string;
  size: number;
  created: string; // ISO
}

/** The folder backups go to: Settings → Backups, else ./backups (in Docker: the /app/backups volume). */
export const backupDir = () => path.resolve(getSettings().backup.dir || DEFAULT_BACKUP_DIR);

const stamp = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;

/** Check a folder can hold backups (creating it if needed). Returns a plain-language problem, or null. */
export function checkFolder(dir: string): string | null {
  if (!dir.trim()) return null;
  if (!path.isAbsolute(dir)) return 'Enter a full folder path, e.g. D:\\CanonBackups or /mnt/backups.';
  try {
    fs.mkdirSync(dir, { recursive: true });
    const probe = path.join(dir, `.canon-write-test-${process.pid}`);
    fs.writeFileSync(probe, 'ok');
    fs.rmSync(probe);
    return null;
  } catch (e) {
    return `Canon cannot write to this folder (${(e as NodeJS.ErrnoException).code ?? (e as Error).message}). Check that the drive is connected and the folder is not read-only.`;
  }
}

export function listBackups(dir = backupDir()): BackupFile[] {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((n) => NAME_RE.test(n))
    .map((name) => {
      const st = fs.statSync(path.join(dir, name));
      return { name, size: st.size, created: st.mtime.toISOString() };
    })
    .sort((a, b) => b.created.localeCompare(a.created));
}

/**
 * When Canon starts: scratch files a crash left behind — copies in the data folder made while backing up, restoring
 * or encrypting (some of them plain), and half-written backups in the backup folder — are removed.
 */
export function sweepScratch() {
  const gone = (f: string) => {
    try {
      fs.rmSync(f, { force: true });
    } catch { /* in use: next time */ }
  };
  const data = path.dirname(config.dbPath);
  if (fs.existsSync(data)) for (const n of fs.readdirSync(data)) if (SCRATCH_RE.test(n)) gone(path.join(data, n));
  for (const d of [backupDir(), path.join(backupDir(), 'archives')]) {
    if (fs.existsSync(d)) for (const n of fs.readdirSync(d)) if (/^canon-.*\.tmp$/.test(n)) gone(path.join(d, n));
  }
}

const canonVersion = () => {
  try {
    return (JSON.parse(fs.readFileSync(path.join(config.root, 'package.json'), 'utf8')) as { version: string }).version;
  } catch {
    return '';
  }
};

/** Names given to backups still being written (two started in the same minute must not take the same one). */
const beingMade = new Set<string>();

/** What a backup made now would do: where it goes, and from what. */
function planBackup(dir: string): BackupJob & { dest: string } {
  fs.mkdirSync(dir, { recursive: true });
  // configured encryption with a missing or damaged key stops here (never a plain copy instead)
  const password = dbEncrypted() ? null : keyForBackup(getSettings().backup.encrypted);
  const ext = dbEncrypted() || password ? '.db.enc' : '.db';
  let dest = path.join(dir, `canon-${stamp()}${ext}`);
  // (a plain copy of that name waiting to be encrypted will want it too)
  const taken = (f: string) => fs.existsSync(f) || beingMade.has(f) || (ext === '.db.enc' && fs.existsSync(f.slice(0, -4)));
  for (let i = 2; taken(dest); i++) dest = path.join(dir, `canon-${stamp()}-${i}${ext}`);
  if (!dbEncrypted()) return { kind: 'copy', dest, src: config.dbPath, password };
  // an encrypted Canon: a backup package (0.19.3) — the database and every archived year in one file, encrypted with
  // the backup key (copies re-keyed in the data folder, never in plain). One file is the whole of the church's data,
  // so the copy in Google Drive is complete.
  const archives = fs.existsSync(archiveDir()) ? fs.readdirSync(archiveDir()).filter((n) => /^canon-archive-\d{4}\.db$/.test(n) && fs.statSync(path.join(archiveDir(), n)).size > 0).sort() : [];
  return {
    kind: 'package', dest, keys: loadKeys()!, recovery: backupKeyForRecovery(), meta: { canon: canonVersion(), schema: schemaVersion() },
    sources: [
      { name: 'canon.db', kind: 'database', src: config.dbPath, key: dbKey() },
      ...archives.map((n) => ({ name: n, kind: 'archive' as const, src: path.join(archiveDir(), n), key: dbKey() })),
    ],
  };
}
function backupMade(job: { kind: string; dest: string }): BackupFile & { path: string } {
  // archive files (one per archived year) go along with every backup (a package has them inside)
  if (job.kind === 'copy') copyArchivesTo(path.dirname(job.dest));
  setMeta('last_backup_at', new Date().toISOString());
  const st = fs.statSync(job.dest);
  return { name: path.basename(job.dest), path: job.dest, size: st.size, created: st.mtime.toISOString() };
}
/** A full disk or an unplugged drive, in words. */
function backupProblem(e: unknown): Error {
  const code = String((e as { code?: string }).code ?? '');
  const why = /ENOSPC|SQLITE_FULL/.test(code) ? 'The backup was not made: the disk is full.'
    : /ENOENT|ENODEV|EIO|ENXIO|SQLITE_CANTOPEN|SQLITE_IOERR/.test(code) ? 'The backup was not made: Canon could not write to the backup folder (is the drive connected?).'
      : /EACCES|EPERM|EROFS/.test(code) ? 'The backup was not made: Canon may not write to the backup folder.' : null;
  return why ? Object.assign(new Error(`${why} (${code})`), { status: 409 }) : (e as Error);
}

/** Write a backup now, with everything else waiting: for a restore and Encrypt now, where the data must hold still. */
export function createBackup(dir = backupDir()): BackupFile & { path: string } {
  try {
    const job = planBackup(dir);
    runBackupJob(job);
    return backupMade(job);
  } catch (e) {
    throw backupProblem(e);
  }
}

/** Every backup being written (two at once when the backup folder is changed meanwhile). */
const running = new Set<Promise<unknown>>();
let making: { dir: string; done: Promise<BackupFile & { path: string }> } | null = null;
/**
 * Write a backup while Canon goes on answering (0.22.0 audit: a large one stopped everyone for most of a minute).
 * Asked for again while one is being written, that one is the answer.
 */
export function createBackupAside(dir = backupDir()): Promise<BackupFile & { path: string }> {
  if (making?.dir === dir) return making.done;
  const done = (async () => {
    let dest = '';
    try {
      const job = planBackup(dir);
      dest = job.dest;
      beingMade.add(dest);
      await runBackupJobAside(job);
      return backupMade(job);
    } catch (e) {
      throw backupProblem(e);
    } finally {
      beingMade.delete(dest);
    }
  })();
  const mine = { dir, done };
  making = mine;
  running.add(done);
  const over = () => {
    if (making === mine) making = null;
    running.delete(done);
  };
  done.then(over, over);
  return done;
}
/** Wait for a backup being written (it reads the database file, which is about to be replaced or encrypted). */
export async function backupFinished() {
  while (running.size) await Promise.allSettled([...running]);
}

/** Resolve a backup file name safely inside the backup folder (no path tricks). */
export function backupPath(name: string): string | null {
  if (!NAME_RE.test(name)) return null;
  const p = path.join(backupDir(), name);
  return fs.existsSync(p) ? p : null;
}

export function deleteBackup(name: string): boolean {
  const p = backupPath(name);
  if (!p) return false;
  fs.rmSync(p);
  return true;
}

/** Keep the newest `keep` backups, delete older ones. Returns how many were removed. */
export function prune(keep: number, dir = backupDir()): number {
  if (keep <= 0) return 0;
  const old = listBackups(dir).slice(keep);
  for (const b of old) fs.rmSync(path.join(dir, b.name));
  return old.length;
}

export const lastBackupAt = () => getMeta('last_backup_at') ?? null;

// ---------------------------------------------------------------- restore

/** Tables every Canon database has; a file without them is not a Canon backup. */
const CANON_TABLES = ['settings', 'users', 'services', 'service_items', 'songs', 'texts', 'people'];

/**
 * Run fn on the plain database of a backup: the file itself, or (encrypted) a decrypted copy in the data folder that
 * is removed afterwards. The password is needed only for a backup made with another backup password.
 */
export async function withPlainBackup<T>(file: string, password: string | null | undefined, fn: (plain: string) => T | Promise<T>): Promise<T> {
  if (!isEncrypted(file)) return fn(file);
  const tmp = path.join(path.dirname(config.dbPath), `.restore-${process.pid}-${Date.now()}.db`);
  try {
    decryptFile(file, tmp, password);
    return await fn(tmp);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

/** Check that a file is a readable Canon database this version can open. Returns a plain-language problem, or null. */
export function checkBackupFile(file: string, key: Buffer | null = null): string | null {
  let src: Db | null = null;
  try {
    src = openDb(file, { readonly: true, key });
    const tables = new Set((src.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map((r) => r.name));
    if (CANON_TABLES.some((t) => !tables.has(t))) return 'This file is not a Canon backup.';
    const v = (src.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
    if (v > schemaVersion()) return 'This backup was made by a newer version of Canon. Update Canon first, then restore it.';
    const ok = (src.prepare('PRAGMA quick_check').get() as { quick_check: string }).quick_check;
    if (ok !== 'ok') return 'This backup file is damaged and cannot be restored.';
    return null;
  } catch {
    return 'This file is not a Canon backup (it could not be opened as a database).';
  } finally {
    src?.close();
  }
}

/**
 * Replace all of Canon's data with a backup: a copy of the current data is saved first, the database is closed, the
 * backup (copied into the data folder) takes its place and is opened, then the schema is brought up to date. If the
 * swap fails, the database as it was is put back. Everyone is signed out, and AI assistants are disconnected: the backup's
 * own sign-ins may be ones that were ended since. `keepSession` is the restoring administrator's (its hash), which stays.
 */
export async function restoreBackup(file: string, password?: string | null, keepSession: string | null = null): Promise<{ safety: string; restored_schema: number }> {
  await backupFinished();
  // the backup, copied into the data folder as a database: still encrypted (a backup of an encrypted Canon), or
  // decrypted (one made with a backup password, before 0.19.0), or as it is (a plain one)
  // a package (0.19.3): its database and its archived years
  if (isPackage(file)) {
    const u = unwrapPackage(file, loadKeys(), password);
    const parts = [u.database, ...u.archives.map((a) => a.file)];
    try {
      const problem = checkBackupFile(u.database, u.key);
      if (problem) throw Object.assign(new Error(problem), { status: 400 });
      for (const f of parts) {
        const d = openDb(f, { key: u.key });
        try {
          rekeyDb(d, dbKey());
          // its two-step secrets were sealed with that backup's key: sealed again with this Canon's
          if (f === u.database) resealTotpSecrets(d, u.key, loadKeys()?.backup ?? null);
        } finally {
          d.close();
        }
      }
      return await restoreInto(u.database, path.basename(file), keepSession, u.archives);
    } finally {
      for (const f of parts) fs.rmSync(f, { force: true });
    }
  }
  const incoming = scratch(path.dirname(config.dbPath), 'restore-in');
  try {
    let key: Buffer | null = null;
    if (isBackupV2(file)) key = unwrapBackupFile(file, incoming, loadKeys(), password);
    else if (isEncrypted(file)) decryptFile(file, incoming, password);
    else fs.copyFileSync(file, incoming);
    const problem = checkBackupFile(incoming, key);
    if (problem) throw Object.assign(new Error(problem), { status: 400 });
    // given this database's own key (or none, while this Canon isn't encrypted)
    if (key || dbKey()) {
      const d = openDb(incoming, { key });
      try {
        rekeyDb(d, dbKey());
        if (key) resealTotpSecrets(d, key, loadKeys()?.backup ?? null);
      } finally {
        d.close();
      }
    }
    return await restoreInto(incoming, path.basename(file), keepSession);
  } finally {
    fs.rmSync(incoming, { force: true });
  }
}

/**
 * Put a prepared database (keyed as the live one) in the live database's place, then bring it up to date. With a
 * package's archived years, they take the place of the archived years there were (those are set aside in
 * data/pre-restore/), so the data is as it was when the backup was made.
 */
async function restoreInto(incoming: string, name: string, keepSession: string | null, archives?: { name: string; file: string }[]): Promise<{ safety: string; restored_schema: number }> {
  // settings that belong to this computer, not to the data: kept as they are
  const here = getSettings();
  const keep = { backup: here.backup, public_url: here.public_url, trust_proxy: here.trust_proxy, trusted_proxies: here.trusted_proxies };
  // the connections to Google Drive and to the backup storage belong to this computer too
  const places = ['gdrive', 's3'].map((k) => [k, getMeta(k)] as const);
  const safety = createBackup();
  let restored = 0;
  try {
    const src = openDb(incoming, { key: dbKey() });
    try {
      restored = (src.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
      // an older backup is brought up to date before it takes the database's place: should that fail, nothing has changed
      src.exec('PRAGMA foreign_keys = ON');
      applyMigrations(src);
      // ended sign-ins and AI connections go before it is the database, should Canon stop straight after
      src.prepare('DELETE FROM sessions WHERE token_hash IS NOT ?').run(keepSession);
      src.exec('DELETE FROM oauth_tokens; DELETE FROM oauth_codes;');
      // and what belongs to this computer goes in: Canon must not start with another one's backup folder or address
      const put = src.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
      for (const [k, v] of Object.entries(keep)) if (v !== undefined) put.run(k, JSON.stringify(v));
      for (const [k, v] of places) {
        if (v) put.run(`_${k}`, v);
        else src.prepare('DELETE FROM settings WHERE key = ?').run(`_${k}`);
      }
    } finally {
      src.close();
    }
    reopenDb(() => {
      // the database's write-ahead log was folded in when it closed. The backup replaces it in one step: there is never a
      // moment without a database, in which Canon stopping would start as an empty one (review of the 0.22.0 fixes)
      for (const x of ['-wal', '-shm']) fs.rmSync(config.dbPath + x, { force: true });
      fs.renameSync(incoming, config.dbPath);
    });
  } finally {
    fs.rmSync(incoming, { force: true });
  }
  if (archives) {
    const dir = archiveDir();
    const now = fs.existsSync(dir) ? fs.readdirSync(dir).filter((n) => /^canon-archive-\d{4}\.db$/.test(n)) : [];
    if (now.length) {
      const aside = path.join(path.dirname(config.dbPath), 'pre-restore', `archives-${stamp()}-${Date.now() % 100000}`);
      fs.mkdirSync(aside, { recursive: true });
      for (const n of now) fs.renameSync(path.join(dir, n), path.join(aside, n));
    }
    fs.mkdirSync(dir, { recursive: true });
    for (const a of archives) fs.renameSync(a.file, path.join(dir, a.name));
  }
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  migrate();
  // melodies in an older backup (written for an earlier jpFun), in today's notation
  void upgradeMelodies().catch((e) => console.warn(`melodies: ${(e as Error).message}`));
  // two-step secrets an older backup kept in plain are sealed with this Canon's keys
  sealTotpSecrets(db);
  // sign-ins and AI connections ended since the backup was made must not come back with it
  run('DELETE FROM sessions WHERE token_hash IS NOT ?', keepSession);
  run('DELETE FROM oauth_tokens');
  run('DELETE FROM oauth_codes');
  clearSettingsCache();
  updateSettings(keep);
  for (const [k, v] of places) v ? setMeta(k, v) : deleteMeta(k);
  // an older backup may still hold visitors' details since erased, or records since archived
  try {
    syncArchiveIndex();
    eraseVisitorContacts(getSettings().retention.visitor_contact_months);
  } catch (e) {
    console.error('After the restore, the archived years could not be read (the daily tidy tries again):', (e as Error).message);
  }
  setMeta('last_backup_at', safety.created);
  setMeta('last_restore', JSON.stringify({ at: new Date().toISOString(), from: name, safety: safety.name }));
  logChange({ entity: 'backups', entity_id: null, action: 'update', summary: `Restored backup ${name}${archives ? ` with ${archives.length} archived year${archives.length === 1 ? '' : 's'}` : ''} (the data before it was saved as ${safety.name})` });
  return { safety: safety.name, restored_schema: restored };
}

/**
 * The newest backup made here, when it is encrypted (the only kind sent to Google Drive and to the backup storage). One
 * brought in from elsewhere (…-upload) isn't sent: an older copy just fetched would go back as if it were the newest.
 */
export function newestEncrypted(dir = backupDir()): { name: string; path: string } | null {
  const b = listBackups(dir).find((x) => !/-upload\d*\.db/.test(x.name));
  return b && b.name.endsWith('.db.enc') ? { name: b.name, path: path.join(dir, b.name) } : null;
}

/** Save an uploaded backup file into the backup folder (under a backup-style name) and return its path. */
export function saveUpload(data: Buffer, dir = backupDir()): string {
  fs.mkdirSync(dir, { recursive: true });
  const file = uploadName(dir, data.subarray(0, 9).toString() === 'CANONENC1' || isEncryptedBackupData(data) ? '.db.enc' : '.db');
  fs.writeFileSync(file, data);
  return file;
}
function uploadName(dir: string, ext: string): string {
  let file = path.join(dir, `canon-${stamp()}-upload${ext}`);
  for (let i = 2; fs.existsSync(file) || beingMade.has(file); i++) file = path.join(dir, `canon-${stamp()}-upload${i}${ext}`);
  return file;
}

/** Copy a backup from the storage into the backup folder, to restore from the list as usual; its path. */
export async function copyFromS3(name: string, dir = backupDir()): Promise<string> {
  fs.mkdirSync(dir, { recursive: true });
  const file = uploadName(dir, '.db.enc');
  beingMade.add(file);
  try {
    // under its own name only once all of it is there (a half-fetched one is swept when Canon starts)
    await downloadFromS3(name, `${file}.tmp`);
    fs.renameSync(`${file}.tmp`, file);
    return file;
  } finally {
    beingMade.delete(file);
  }
}

let testing: Promise<BackupCheck & { file: string }> | null = null;
/**
 * Test a restore: fetch the newest copy from the storage, open it as a restore would and read it through, in the data
 * folder. The church's data isn't touched, and the fetched copy isn't kept.
 */
export function testS3Restore(): Promise<BackupCheck & { file: string }> {
  testing ??= (async () => {
    const tmp = scratch(path.dirname(config.dbPath), 'restore');
    let file: string | undefined;
    try {
      file = (await listS3Backups())[0]?.name;
      if (!file) throw new S3Error('There is no backup in the storage yet. Send one first.');
      await downloadFromS3(file, tmp);
      const r = await runBackupJobAside({ kind: 'check', src: tmp, keys: loadKeys(), schema: schemaVersion() });
      noteS3Test({ ok: true, file });
      return { ...r, file };
    } catch (e) {
      const error = (e as Error).message;
      noteS3Test({ ok: false, file, error });
      throw e instanceof S3Error ? e : new S3Error(error);
    } finally {
      fs.rmSync(tmp, { force: true });
    }
  })().finally(() => {
    testing = null;
  });
  return testing;
}

export function lastRestore(): { at: string; from: string; safety: string } | null {
  try {
    return JSON.parse(getMeta('last_restore') ?? 'null');
  } catch {
    return null;
  }
}

/** When the next automatic backup is due (ISO), or null when automatic backups are off. */
export function nextDue(): string | null {
  const { auto } = getSettings().backup;
  if (auto === 'off') return null;
  const last = lastBackupAt();
  const period = (auto === 'daily' ? 1 : 7) * 86400_000;
  const due = last ? Date.parse(last) + period : Date.now();
  // after a failure: half an hour, then an hour, two … up to twelve
  const f = backupFailure();
  return new Date(f ? Math.max(due, Date.parse(f.at) + retryAfter(f.count)) : due).toISOString();
}
const retryAfter = (failures: number) => Math.min(12 * 3600_000, 1800_000 * 2 ** (failures - 1)) - 60_000;

export interface BackupFailure { at: string; since: string; count: number; error: string }
/** The automatic backups are failing (since when, how often, why), or null: any backup made since ends it. */
export function backupFailure(): BackupFailure | null {
  try {
    const f = JSON.parse(getMeta('backup_failure') ?? 'null') as BackupFailure | null;
    const last = lastBackupAt();
    return f && !(last && last >= f.at) ? f : null;
  } catch {
    return null;
  }
}
function noteFailure(error: string): BackupFailure {
  const was = backupFailure();
  const at = new Date().toISOString();
  const f = { at, since: was?.since ?? at, count: (was?.count ?? 0) + 1, error: error.slice(0, 300) };
  setMeta('backup_failure', JSON.stringify(f));
  return f;
}
/** What administrators are told on every page: automatic backups, or the copies sent elsewhere, are failing. */
export function backupTrouble() {
  const f = getSettings().backup.auto === 'off' ? null : backupFailure();
  const told = (x: { since: string; error: string } | null) => x && { since: x.since, error: x.error };
  return { backup: told(f), drive: told(driveFailure()), s3: told(s3Failure()), last: lastBackupAt() };
}

export interface TidyDuty {
  key: string;
  /** what it does, for the log and the Security checklist */
  what: string;
  run: (log: (s: string) => void) => unknown;
}

/**
 * The daily tidy's duties, each on its own: one that fails no longer skips the rest (Daedalus Workshop study of
 * 0.19.10: they ran in one try, so a log that couldn't be pruned stopped the privacy erasure). The erasure goes first.
 */
export const TIDY_DUTIES: TidyDuty[] = [
  {
    key: 'erase', what: 'Erasing visitors’ contact details',
    run: (log) => {
      const months = getSettings().retention.visitor_contact_months;
      const v = eraseVisitorContacts(months);
      if (v.visitors || v.log) {
        log(`records: erased the details of ${v.visitors} visitors (and ${v.log} change-log copies) past the keep period`);
        logChange({ entity: 'service_records', entity_id: null, action: 'update', summary: `Visitors’ contact details erased after ${months} months: ${v.visitors} visitors, ${v.log} change-log copies` });
      }
    },
  },
  {
    // sheet music upload links that have expired (0.21.7: until now only when the next link was made)
    key: 'upload-links', what: 'Removing expired upload links',
    run: (log) => {
      const n = pruneUploadLinks();
      if (n) log(`library: removed ${n} expired sheet music upload link${n === 1 ? '' : 's'}`);
    },
  },
  {
    // the change log and AI activity log keep only as many months as Settings says
    key: 'logs', what: 'Pruning the logs',
    run: (log) => {
      const { change_log_months, mcp_audit_months } = getSettings().retention;
      const a = pruneChanges(change_log_months);
      const b = pruneAudit(mcp_audit_months);
      const c = pruneMemberViews(change_log_months);
      if (a || b || c) log(`logs: removed ${a} change-log, ${b} AI-activity and ${c} member-view entries past the keep period`);
    },
  },
  {
    key: 'meetings', what: 'Creating meetings ahead',
    run: (log) => {
      const m = createAllMeetingsAhead();
      if (m) log(`meetings: created ${m} meetings ahead from the groups' meeting patterns`);
    },
  },
  {
    // lending self-service: check the public address again (a gate), drop old sign-in codes
    key: 'self_service', what: 'Checking the lending library’s self-service',
    run: async () => {
      const s = await import('./lending-self.ts');
      s.pruneCodes();
      await s.checkPublicAddress(true);
    },
  },
  {
    // the lending library's due-date and overdue e-mails (when it is on and its rules say so)
    key: 'reminders', what: 'Sending the library’s reminders',
    run: async (log) => {
      const r = await (await import('./lending-reminders.ts')).dailyLoanReminders();
      if (r && (r.sent || r.failed)) log(`library: sent ${r.sent} loan reminders${r.failed ? `, ${r.failed} failed` : ''}`);
    },
  },
  { key: 'size', what: 'Recording the storage size', run: () => recordSizeSnapshot() },
];

export interface TidyStatus { at: string; failed: Record<string, { what: string; error: string }> }

/** Run the daily tidy as Canon: every duty, whatever happens to the others; what failed is kept for the checklist. */
export async function dailyTidy(log: (s: string) => void = console.log, duties: TidyDuty[] = TIDY_DUTIES) {
  const failed: TidyStatus['failed'] = {};
  await asSystem(async () => {
    for (const d of duties) {
      try {
        await d.run(log);
      } catch (e) {
        const error = (e as Error)?.message ?? String(e);
        failed[d.key] = { what: d.what, error: error.slice(0, 300) };
        log(`tidy: ${d.what} failed — ${error}`);
      }
    }
  });
  const status: TidyStatus = { at: new Date().toISOString(), failed };
  setMeta('tidy_status', JSON.stringify(status));
}

/** How the last daily tidy went (Settings → Security & privacy warns when a duty failed). */
export function tidyStatus(): TidyStatus | null {
  try {
    return JSON.parse(getMeta('tidy_status') ?? 'null') as TidyStatus | null;
  } catch {
    return null;
  }
}

let timer: NodeJS.Timeout | null = null;
/** Every timer the scheduler started, so Canon can stop them when it stops. */
const timers: NodeJS.Timeout[] = [];

/** Stop the backup checks and the daily tidy (Canon is stopping). How many timers were stopped. */
export function stopSchedulers(): number {
  const n = timers.length;
  for (const t of timers.splice(0)) clearTimeout(t);
  timer = null;
  return n;
}

/** Where the newest backup is sent, and how each says that it is failing. */
const PLACES = [
  { failure: driveFailure, send: syncToDrive, notice: 'drive_failing' },
  { failure: s3Failure, send: syncToS3, notice: 's3_failing' },
] as const;

/** One check of the scheduler: a backup when one is due, then the newest to where backups are sent. Never throws. */
export const automaticBackup = (log: (s: string) => void = console.log) => asSystem(async () => {
  try {
    const due = nextDue();
    if (due && Date.parse(due) <= Date.now()) {
      const b = await createBackupAside();
      const removed = prune(getSettings().backup.keep);
      log(`backup: automatic backup ${b.name}${removed ? `, removed ${removed} old` : ''}`);
    }
  } catch (e) {
    log(`backup: automatic backup failed — ${(e as Error).message}`);
    try {
      const f = noteFailure((e as Error).message);
      // once may be a drive unplugged for a moment: the second time in a row, the administrators get an e-mail
      if (f.count === 2) await emailAdmins('backup_failing', f.error);
    } catch (e2) {
      log(`backup: the failure could not be recorded — ${(e2 as Error).message}`);
    }
  }
  // the newest backup to Google Drive and the backup storage, when connected (also one made by `npm run backup` since
  // the last check); each on its own: one that fails, or is slow, doesn't hold up the other
  await Promise.all(PLACES.map(async (p) => {
    try {
      const before = p.failure();
      if (before && Date.parse(before.at) + retryAfter(before.count) > Date.now()) return;
      await p.send(newestEncrypted(), log);
      const now = p.failure();
      if (now && now.count === 2 && now.at !== before?.at) await emailAdmins(p.notice, now.error);
    } catch {
      /* the folder can't be read: reported in Settings → Backups */
    }
  }));
});

/** Check every 30 minutes whether an automatic backup is due (also shortly after start-up). */
export function startBackupScheduler(log: (s: string) => void = console.log) {
  if (timer) return;
  try {
    // archives made by 0.11.0 (or copied in by hand): their services' records become read-only here too
    const n = syncArchiveIndex();
    if (n) log(`archives: ${n} archived service records linked`);
  } catch (e) {
    log(`archives: could not read the archive files — ${(e as Error).message}`);
  }
  const tick = () => void automaticBackup(log);
  const tidy = () => void dailyTidy(log);
  timer = setInterval(tick, 30 * 60_000);
  timers.push(setTimeout(tidy, 90_000), setInterval(tidy, 24 * 3600_000), setTimeout(tick, 60_000), timer);
  for (const t of timers) t.unref();
}
