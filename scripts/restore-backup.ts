// Restore a backup by hand, with Canon stopped (0.19.1 review, C) — when Canon won't start, or on a new computer
// after the old one was lost. In-app restore (Settings → Backups) is the usual way; this is for when there is no app.
//   npm run restore-backup -- <backup file> [recovery key or backup password]
//   docker compose run --rm --user node canon npm run restore-backup -- /app/backups/<file> [recovery key]
//
// It opens the backup (this computer's backup key; else the recovery key, or for a backup from before 0.19.0 its
// backup password), checks it, gives it this Canon's own database key, sets the database there was aside in
// data/pre-restore/ and puts the backup in its place. Archived years found next to the backup (its archives/ folder)
// that this Canon doesn't have are brought back too. Nothing is ever written in plain where it stays.
// On a computer with no keys yet (a new one), new keys are made and a new recovery key is shown: print it.
// It never loads the rest of Canon, which would open the database it is replacing.
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../server/config.ts';
import { MIGRATIONS } from '../server/migrations.ts';
import { openDb, rekeyDb } from '../server/lib/sqlite.ts';
import { KeysLockedError, createKeys, keysExist, loadKeys, makeRecoveryKey, recoveryInfo, unlockWithRecovery, type Keys } from '../server/lib/keys.ts';
import { holdDataFolder } from '../server/lib/data-lock.ts';
import { isBackupV2, isPackage, scratch, unwrapBackupFile, unwrapPackage } from '../server/lib/backup-file.ts';
import { decryptFile, isEncrypted as isPasswordBackup } from '../server/lib/backup-crypto.ts';
import { resealTotpSecrets } from '../server/lib/secret-field.ts';

const [fileArg, secretArg] = process.argv.slice(2);
const fail = (msg: string): never => {
  console.error(msg);
  process.exit(1);
};
if (!fileArg) fail('Usage: npm run restore-backup -- <backup file> [recovery key or backup password]   (with Canon stopped)');
const file = path.resolve(fileArg);
if (!fs.existsSync(file)) fail(`There is no file ${file}.`);
const secret = secretArg?.trim() || null;
const data = path.dirname(config.dbPath);
fs.mkdirSync(data, { recursive: true });

// ---------------------------------------------------------------- Canon must be stopped
// asked of the lock Canon holds while it runs (lib/data-lock.ts), which is gone however it ended — not of a file a power
// cut leaves behind, or a process number, which in Docker is always the same. Held until this script ends.
if (!holdDataFolder()) fail('Canon is running: stop it first (the icon by the clock → Exit, `docker compose stop canon`, or close its window).');

// ---------------------------------------------------------------- this Canon's keys (or new ones)
let keys: Keys | null = null;
let madeKeys = false;
const encryptWanted = process.env.CANON_ENCRYPT !== '0';
if (keysExist()) {
  try {
    keys = loadKeys();
  } catch (e) {
    if (!(e instanceof KeysLockedError)) fail((e as Error).message);
    // keys this computer can't open: the recovery key given opens them (and locks them to this computer again)
    if (!secret) fail('This Canon\'s keys can\'t be opened on this computer. Give its recovery key after the file name.');
    try {
      keys = unlockWithRecovery(secret!);
    } catch (e2) {
      fail((e2 as Error).message);
    }
  }
}

// ---------------------------------------------------------------- the backup, as a database in the data folder
let incoming = scratch(data, 'restore-in');
// a package (0.19.3) brings its archived years with it: they take the place of the ones here
let packageArchives: { name: string; file: string }[] | null = null;
const cleanup = () => {
  fs.rmSync(incoming, { force: true });
  for (const a of packageArchives ?? []) fs.rmSync(a.file, { force: true });
};
let backupKey: Buffer | null = null;
try {
  if (isPackage(file)) {
    const u = unwrapPackage(file, keys, secret);
    incoming = u.database;
    packageArchives = u.archives;
    backupKey = u.key;
  } else if (isBackupV2(file)) backupKey = unwrapBackupFile(file, incoming, keys, secret);
  else if (isPasswordBackup(file)) decryptFile(file, incoming, secret);
  else fs.copyFileSync(file, incoming);
} catch (e) {
  cleanup();
  fail((e as Error).message);
}

// checked as in-app restore does: Canon's tables, a version this Canon knows, an intact file
try {
  const d = openDb(incoming, { key: backupKey, readonly: true });
  const tables = new Set((d.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map((r) => r.name));
  const v = (d.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
  const ok = (d.prepare('PRAGMA quick_check').get() as { quick_check: string }).quick_check;
  d.close();
  if (['settings', 'users', 'services', 'people'].some((t) => !tables.has(t))) throw new Error('This file is not a Canon backup.');
  if (v > MIGRATIONS.length) throw new Error('This backup was made by a newer version of Canon. Install that version first.');
  if (ok !== 'ok') throw new Error('This backup file is damaged.');
} catch (e) {
  cleanup();
  fail((e as Error).message);
}

// a new computer: its keys are made only now, when the backup has opened (a try without the recovery key leaves nothing)
if (!keys && encryptWanted) {
  keys = createKeys();
  madeKeys = true;
}

// this Canon's own key (or none, when it isn't encrypted) — the database and a package's archived years
if (backupKey || keys) {
  for (const f of [incoming, ...(packageArchives ?? []).map((a) => a.file)]) {
    const d = openDb(f, { key: backupKey });
    try {
      rekeyDb(d, keys?.db ?? null);
      // its two-step secrets were sealed with the backup's key: sealed again with this Canon's (0.19.9)
      if (f === incoming && backupKey) resealTotpSecrets(d, backupKey, keys?.backup ?? null);
    } finally {
      d.close();
    }
  }
}

// sign-ins and AI connections ended since the backup was made must not come back with it (as in-app restore does)
{
  const d = openDb(incoming, { key: keys?.db ?? null });
  try {
    for (const t of ['sessions', 'oauth_tokens', 'oauth_codes']) {
      if (d.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(t)) d.exec(`DELETE FROM ${t}`);
    }
  } finally {
    d.close();
  }
}

// ---------------------------------------------------------------- the database there was steps aside; the backup takes its place
const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
if (fs.existsSync(config.dbPath)) {
  const aside = path.join(data, 'pre-restore');
  fs.mkdirSync(aside, { recursive: true });
  const kept = path.join(aside, `canon-before-restore-${stamp}.db`);
  // its write-ahead log goes with it, so the copy set aside is whole
  for (const x of ['', '-wal', '-shm']) if (fs.existsSync(config.dbPath + x)) fs.renameSync(config.dbPath + x, kept + x);
  console.log(`The database there was is kept as ${kept}${madeKeys ? '' : " (with this Canon's key)"}.`);
}
fs.renameSync(incoming, config.dbPath);

// ---------------------------------------------------------------- archived years: the package's, or those next to an older backup
const archivesHere = path.join(data, 'archives');
const archivesThere = path.join(path.dirname(file), 'archives');
const restored: string[] = [];
const skipped: string[] = [];
if (packageArchives) {
  // the data as it was when the package was made: the archived years here step aside, the package's take their place
  const now = fs.existsSync(archivesHere) ? fs.readdirSync(archivesHere).filter((n) => /^canon-archive-\d{4}\.db$/.test(n)) : [];
  if (now.length) {
    const aside = path.join(data, 'pre-restore', `archives-${stamp}`);
    fs.mkdirSync(aside, { recursive: true });
    for (const n of now) fs.renameSync(path.join(archivesHere, n), path.join(aside, n));
    console.log(`The archived years there were are kept in ${aside}.`);
  }
  fs.mkdirSync(archivesHere, { recursive: true });
  for (const a of packageArchives) {
    fs.renameSync(a.file, path.join(archivesHere, a.name));
    restored.push(a.name);
  }
} else if (fs.existsSync(archivesThere)) {
  for (const n of fs.readdirSync(archivesThere)) {
    const m = /^(canon-archive-\d{4}\.db)(\.enc)?$/.exec(n);
    if (!m) continue;
    const dest = path.join(archivesHere, m[1]);
    if (fs.existsSync(dest)) {
      skipped.push(m[1]);
      continue;
    }
    const src = path.join(archivesThere, n);
    const tmp = scratch(data, 'restore-in');
    try {
      let k: Buffer | null = null;
      if (isBackupV2(src)) k = unwrapBackupFile(src, tmp, backupKey ? { db: backupKey, backup: backupKey } : keys, secret);
      else if (isPasswordBackup(src)) decryptFile(src, tmp, secret);
      else fs.copyFileSync(src, tmp);
      const d = openDb(tmp, { key: k });
      try {
        if (k || keys) rekeyDb(d, keys?.db ?? null);
      } finally {
        d.close();
      }
      fs.mkdirSync(archivesHere, { recursive: true });
      fs.renameSync(tmp, dest);
      restored.push(m[1]);
    } catch (e) {
      fs.rmSync(tmp, { force: true });
      console.error(`${n} was not brought back: ${(e as Error).message}`);
    }
  }
}

console.log(`Restored ${path.basename(file)}.${restored.length ? ` Archived years brought back: ${restored.join(', ')}.` : ''}${skipped.length ? ` Already here (kept): ${skipped.join(', ')}.` : ''}`);
if (madeKeys || (keys && !recoveryInfo())) {
  // new keys, or keys nobody has a recovery key for yet: their recovery key, shown this once
  const r = makeRecoveryKey();
  console.log('');
  console.log('This computer has its own encryption keys. Their RECOVERY KEY is shown only now — print it or write it down,');
  console.log('and keep it away from this computer (the backup\'s old recovery key still opens the old backups):');
  console.log('');
  console.log(`    ${r.key}      (ID ${r.id})`);
  console.log('');
}
console.log('Start Canon now. It upgrades the database if the backup is from an older version.');
