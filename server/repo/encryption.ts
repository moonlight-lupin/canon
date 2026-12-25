// Encrypting Canon's data (0.19.0): the status for Settings → Security & privacy and the administrators' banner,
// encrypting a database that was made before 0.19.0 (with the plain copies Canon holds), and the recovery key.
// The keys themselves: lib/keys.ts. The database driver: lib/sqlite.ts. Backups: lib/backup-file.ts.
import fs from 'node:fs';
import path from 'node:path';
import QRCode from 'qrcode';
import { db, dbEncrypted, reopenDb, setEncrypted } from '../db.ts';
import { config } from '../config.ts';
import { rekeyDb } from '../lib/sqlite.ts';
import { sealTotpSecrets } from '../lib/secret-field.ts';
import { backupKeyForRecovery, clearEncrypting, createKeys, keyProtection, loadKeys, machineAccount, makeRecoveryKey, markEncrypting, recoveryInfo, type Keys } from '../lib/keys.ts';
import { SCRATCH_RE } from '../lib/backup-file.ts';
import { runBackupJob, runBackupJobAside } from '../lib/backup-job.ts';
import { Conflict } from '../lib/table.ts';
import { logChange } from './changelog.ts';
import { backupDir, backupFinished, createBackup } from './backups.ts';

const dataDir = () => path.dirname(config.dbPath);
const BACKUP_RE = /^canon-\d{4}-\d{2}-\d{2}-\d{4}(-\d+|-upload\d*)?\.db$/;
const ARCHIVE_RE = /^canon-archive-\d{4}\.db$/;
const PRE_UPGRADE_RE = /^canon-v\d+-before-v\d+-[\d-]+\.db$/;
export { SCRATCH_RE };

/** A plain SQLite database (its first bytes say so; an encrypted one starts with random bytes). */
const isPlainDb = (file: string) => {
  try {
    const fd = fs.openSync(file, 'r');
    try {
      const b = Buffer.alloc(16);
      fs.readSync(fd, b, 0, 16, 0);
      return b.toString('latin1') === 'SQLite format 3\0';
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return false;
  }
};
const filesIn = (dir: string, re: RegExp) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((n) => re.test(n)).map((n) => path.join(dir, n)) : []);

/** The plain copies Canon holds, by kind (made before the database was encrypted). */
function plainCopies() {
  const bdir = backupDir();
  // a test copy of the church's data (CANON_TEST_COPY=1) leaves its backup folder alone: it may be the real Canon's
  const backupsToo = !config.testCopy;
  return {
    pre_upgrade: filesIn(path.join(dataDir(), 'pre-upgrade'), PRE_UPGRADE_RE).filter(isPlainDb),
    archives: filesIn(path.join(dataDir(), 'archives'), ARCHIVE_RE).filter(isPlainDb),
    backups: backupsToo ? filesIn(bdir, BACKUP_RE).filter(isPlainDb) : [],
    backup_archives: backupsToo ? filesIn(path.join(bdir, 'archives'), ARCHIVE_RE).filter(isPlainDb) : [],
    // (not those of a backup this Canon is making just now)
    scratch: filesIn(dataDir(), SCRATCH_RE).filter((f) => !path.basename(f).includes(`-${process.pid}-`)),
  };
}
/** Plain database files in Canon's folders that Canon didn't make: left alone, but named, so nobody forgets them. */
function othersInFolders(): string[] {
  const known = new Set([path.resolve(config.dbPath)]);
  return [dataDir(), backupDir()]
    .flatMap((d) => (fs.existsSync(d) ? fs.readdirSync(d).map((n) => path.join(d, n)) : []))
    .filter((f) => /\.(db|sqlite|sqlite3)$/i.test(f) && !known.has(path.resolve(f)) && (config.testCopy || !BACKUP_RE.test(path.basename(f))) && !SCRATCH_RE.test(path.basename(f)) && isPlainDb(f));
}

export function encryptionStatus() {
  const plain = plainCopies();
  return {
    encrypted: dbEncrypted(),
    /** how the keys are locked to this computer: dpapi (the Windows account), keychain, secret (CANON_KEY_FILE) or file */
    protection: keyProtection(),
    account: machineAccount(),
    recovery: recoveryInfo(),
    /** where backups go: Encrypt now converts the plain ones there (shown before it does) */
    backup_dir: backupDir(),
    plain_copies: Object.values(plain).flat().map((f) => path.basename(f)),
    others: othersInFolders().map((f) => f),
    /** the plain copies are being encrypted just now (after Encrypt now) */
    converting: !!converting,
  };
}

/** With its QR code twice: a picture for the screen, and drawn (SVG) for the printed sheet. */
const recoveryOut = async (r: { key: string; id: string; made_at: string }) => ({
  ...r,
  qr: await QRCode.toDataURL(r.key, { margin: 1, width: 260, errorCorrectionLevel: 'M' }),
  qr_svg: await QRCode.toString(r.key, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' }),
});

/** A new recovery key, shown once. */
export async function newRecoveryKey() {
  if (!dbEncrypted()) throw new Conflict('Encrypt the database first.');
  const r = makeRecoveryKey();
  logChange({ entity: 'settings', entity_id: null, action: 'update', summary: `A new recovery key was made (ID ${r.id}); the one before no longer opens the database` });
  return recoveryOut(r);
}

/**
 * Encrypt a database made before 0.19.0, in place, with the plain copies Canon holds: a backup first (as backups are
 * made now), then the keys and the recovery key, then the database itself (opened again with its key, to be sure).
 * The answer carries the recovery key, so it goes out as soon as the database is encrypted; the plain copies, which can
 * take minutes, are the caller's next step (convertCopies). With the copies first, a request cut off on the way left an
 * encrypted database whose recovery key nobody had seen (0.22.0 audit).
 */
export async function encryptNow() {
  if (dbEncrypted()) throw new Conflict('The database is encrypted already.');
  await backupFinished();
  const safety = createBackup();
  // keys beside a plain database exist only after an interrupted encryption (db.ts refuses any other plain file)
  const keys: Keys = loadKeys() ?? createKeys();
  markEncrypting(keys);
  const recovery = makeRecoveryKey();
  rekeyDb(db, keys.db);
  setEncrypted(keys);
  reopenDb(() => undefined);
  clearEncrypting();
  // two-step secrets kept in plain while the database wasn't encrypted are sealed with its keys now
  sealTotpSecrets(db);
  // the archived years are opened with the database's key from now on: at once, or nothing could read or back them up
  encryptArchives(keys);
  logChange({ entity: 'settings', entity_id: null, action: 'update', summary: `The database was encrypted (recovery key ID ${recovery.id})` });
  return { recovery: await recoveryOut(recovery), safety: safety.name, copies: Object.values(plainCopies()).flat().length, others: othersInFolders() };
}

/**
 * The live archived years, encrypted with the database's key. After Encrypt now, and when Canon starts: stopped in
 * between, it could neither open nor back them up (review of the 0.22.0 fixes). Which couldn't be, and why.
 */
export function encryptArchives(keys: Keys | null = loadKeys()): { file: string; error: string }[] {
  if (!dbEncrypted() || !keys) return [];
  const failed: { file: string; error: string }[] = [];
  for (const f of plainCopies().archives) {
    try {
      runBackupJob({ kind: 'rekey', src: f, key: keys.db });
    } catch (e) {
      failed.push({ file: path.basename(f), error: (e as Error).message });
      console.error(`Encrypting ${path.basename(f)}: ${(e as Error).message}`);
    }
  }
  return failed;
}

interface Converted { converted: string[]; failed: { file: string; error: string }[]; others: string[] }
let converting: Promise<Converted> | null = null;
/** Encrypt the plain copies, one at a time while Canon goes on; asked again meanwhile, it is the same run. Logged. */
export function convertCopies(): Promise<Converted> {
  converting ??= encryptPlainCopies().then((r) => {
    logChange({ entity: 'settings', entity_id: null, action: 'update', summary: `Plain copies encrypted or removed: ${r.converted.length}${r.failed.length ? `; ${r.failed.length} could not be` : ''}` });
    return r;
  }).finally(() => {
    converting = null;
  });
  return converting;
}

/**
 * The plain copies Canon holds, encrypted: the copies kept before upgrades and the archived years with the database
 * key, backups and their archive copies in the backup format (each plain original removed once its encrypted copy is
 * written). Follows Encrypt now, and again later for any it couldn't do then (a USB drive unplugged, a file in use).
 */
async function encryptPlainCopies(keys: Keys | null = loadKeys()): Promise<Converted> {
  if (!dbEncrypted() || !keys) throw new Conflict('Encrypt the database first.');
  const done: string[] = [];
  const failed: { file: string; error: string }[] = [];
  const step = async (file: string, fn: () => unknown) => {
    try {
      await fn();
      done.push(path.basename(file));
    } catch (e) {
      failed.push({ file: path.basename(file), error: (e as Error).message });
    }
  };
  const inPlace = (file: string) => runBackupJobAside({ kind: 'rekey', src: file, key: keys.db });
  const asBackup = async (file: string, as: 'database' | 'archive') => {
    // never over another backup's file; and as old as it was, since the newest are the ones kept
    let dest = `${file}.enc`;
    for (let i = 2; as === 'database' && fs.existsSync(dest); i++) dest = path.join(path.dirname(file), path.basename(file).replace(/^(canon-\d{4}-\d{2}-\d{2}-\d{4}).*$/, `$1-${i}.db.enc`));
    const { atime, mtime } = fs.statSync(file);
    await runBackupJobAside({ kind: 'wrap', src: file, dest, keys, as, recovery: backupKeyForRecovery() });
    fs.utimesSync(dest, atime, mtime);
    fs.rmSync(file);
  };
  const plain = plainCopies();
  for (const f of plain.pre_upgrade) await step(f, () => inPlace(f));
  // the archived years are the live ones, which Canon opens with its key now: at once, not aside
  for (const f of plain.archives) await step(f, () => runBackupJob({ kind: 'rekey', src: f, key: keys.db }));
  for (const f of plain.backups) await step(f, () => asBackup(f, 'database'));
  for (const f of plain.backup_archives) await step(f, () => asBackup(f, 'archive'));
  for (const f of plain.scratch) await step(f, () => fs.rmSync(f, { force: true }));
  return { converted: done, failed, others: othersInFolders() };
}
