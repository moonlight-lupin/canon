// Backup files of an encrypted Canon (0.19.0, "CANONENC2"): the database (or an archived year) as an SQLCipher file
// encrypted with the BACKUP key — not the database's own key — behind a short header:
//   CANONENC2 | header length (4 bytes, little-endian) | header (JSON) | the encrypted database
// The header says when it was made and carries the backup key locked with the recovery key current then (and that
// recovery key's ID, printed on its sheet). So a backup restores on this computer by itself, and on any other
// computer with the recovery sheet. Nothing in a backup is ever written in plain.
//
// Older backups stay readable: "CANONENC1" (encrypted with a backup password, lib/backup-crypto.ts) and plain .db.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.ts';
import { openDb, rekeyDb } from './sqlite.ts';
import { backupKeyForRecovery, openBackupKey, type Keys } from './keys.ts';

const MAGIC = Buffer.from('CANONENC2');
const PACKAGE = Buffer.from('CANONENC3');
export interface BackupHeader {
  v: 2;
  kind: 'database' | 'archive';
  made_at: string;
  /** the recovery key current when it was made: its ID, and the backup key locked with it */
  recovery: { id: string; sealed: string } | null;
}

const magicOf = (file: string): string => {
  const fd = fs.openSync(file, 'r');
  try {
    const b = Buffer.alloc(9);
    fs.readSync(fd, b, 0, 9, 0);
    return b.toString('latin1');
  } finally {
    fs.closeSync(fd);
  }
};
/** A backup in this format. */
export const isBackupV2 = (file: string) => magicOf(file) === 'CANONENC2';
export const isBackupV2Data = (b: Buffer) => b.subarray(0, 9).equals(MAGIC);
/** A backup package (0.19.3): the database and the archived years in one file. */
export const isPackage = (file: string) => magicOf(file) === 'CANONENC3';
/** Any backup of an encrypted Canon (a single database, or a package). */
export const isEncryptedBackupData = (b: Buffer) => b.subarray(0, 9).equals(MAGIC) || b.subarray(0, 9).equals(PACKAGE);

// ---------------------------------------------------------------- copying in pieces
//
// A backup holds every picture and file of the church: it is copied, checked and written a piece at a time, never read
// whole into memory (0.22.0 audit: it took five times the database's size, and Node reads no file over 2 GB whole).
const PIECE = 1 << 20;

/** Copy bytes of an open file to another (or to nowhere), and return their SHA-256. */
function copyBytes(from: number, at: number, size: number, to: number | null): string {
  const hash = crypto.createHash('sha256');
  const buf = Buffer.allocUnsafe(PIECE);
  for (let done = 0; done < size;) {
    const n = fs.readSync(from, buf, 0, Math.min(PIECE, size - done), at + done);
    if (!n) throw new Error('This backup file is damaged or incomplete.');
    hash.update(buf.subarray(0, n));
    if (to !== null) writeAll(to, buf.subarray(0, n));
    done += n;
  }
  return hash.digest('hex');
}
const writeAll = (fd: number, b: Buffer) => {
  for (let at = 0; at < b.length;) at += fs.writeSync(fd, b, at);
};
function withFile<T>(file: string, flags: string, fn: (fd: number) => T): T {
  const fd = fs.openSync(file, flags);
  try {
    return fn(fd);
  } finally {
    fs.closeSync(fd);
  }
}
/** On the disk, not only in the system's memory. */
export const flushFile = (file: string) => withFile(file, 'r+', (fd) => fs.fsyncSync(fd));

/** A consistent copy of a database (also one in use), with the key it has. */
export function vacuumCopy(src: string, key: Buffer | null, dest: string) {
  if (!fs.existsSync(src)) throw new Error(`There is no file ${src}.`);
  const d = openDb(src, { key });
  try {
    d.pragma('busy_timeout = 10000');
    d.exec(`VACUUM INTO '${dest.replace(/'/g, "''")}'`);
  } finally {
    d.close();
  }
}
/** The database opens with this key and SQLite finds nothing wrong with it. */
export function intact(file: string, key: Buffer | null): boolean {
  const d = openDb(file, { key, readonly: true });
  try {
    return d.pragma('quick_check', { simple: true }) === 'ok';
  } finally {
    d.close();
  }
}

/**
 * Write a backup file: its header, then each part; read back from the disk and compared before it gets its name, so a
 * file that is there under a backup's name is a whole one. On any failure nothing is left behind.
 */
function writeParts(dest: string, magic: Buffer, header: Buffer, parts: { file: string; size: number; sha256: string }[]) {
  const len = Buffer.alloc(4);
  len.writeUInt32LE(header.length);
  const tmp = `${dest}.tmp`;
  try {
    withFile(tmp, 'w', (out) => {
      writeAll(out, Buffer.concat([magic, len, header]));
      for (const p of parts) withFile(p.file, 'r', (fd) => copyBytes(fd, 0, p.size, out));
      fs.fsyncSync(out);
    });
    withFile(tmp, 'r', (fd) => {
      let at = magic.length + 4 + header.length;
      for (const p of parts) {
        if (copyBytes(fd, at, p.size, null) !== p.sha256) throw new Error('The backup could not be read back as it was written: check the drive it goes to.');
        at += p.size;
      }
    });
    fs.renameSync(tmp, dest);
  } catch (e) {
    fs.rmSync(tmp, { force: true });
    throw e;
  }
}
const measured = (file: string) => {
  const size = fs.statSync(file).size;
  return { file, size, sha256: withFile(file, 'r', (fd) => copyBytes(fd, 0, size, null)) };
};
/** Copy a database into the data folder and give the copy the backup key. */
function keyedCopy(src: string, srcKey: Buffer | null, part: string, keys: Keys) {
  vacuumCopy(src, srcKey, part);
  const d = openDb(part, { key: srcKey });
  try {
    rekeyDb(d, keys.backup);
  } finally {
    d.close();
  }
  if (!intact(part, keys.backup)) throw new Error(`${path.basename(src)} is damaged: it could not be backed up.`);
}

/**
 * Write `dest` as a backup of the database file `src` (encrypted with `srcKey`, or plain): a copy is re-keyed to the
 * backup key in the data folder (never in the backup folder, which may be a synced folder or a USB drive: the copy of
 * a plain file is plain until it is re-keyed), then wrapped with the header. `src` is left as it is.
 */
export function writeBackupFile(src: string, srcKey: Buffer | null, dest: string, keys: Keys, kind: BackupHeader['kind'] = 'database', recovery = backupKeyForRecovery()) {
  const part = scratch(path.dirname(config.dbPath), 'part');
  try {
    keyedCopy(src, srcKey, part, keys);
    const header = Buffer.from(JSON.stringify({ v: 2, kind, made_at: new Date().toISOString(), recovery } satisfies BackupHeader));
    writeParts(dest, MAGIC, header, [measured(part)]);
  } finally {
    fs.rmSync(part, { force: true });
  }
}

/** A file that isn't whole is the file's fault, not Canon's (400, not logged as a server error). */
const damaged = (message: string) => Object.assign(new Error(message), { status: 400 });

export function readHeader(file: string): { header: BackupHeader; offset: number } {
  const fd = fs.openSync(file, 'r');
  try {
    const head = Buffer.alloc(13);
    fs.readSync(fd, head, 0, 13, 0);
    if (!head.subarray(0, 9).equals(MAGIC)) throw new Error('Not a Canon backup of this kind.');
    const n = head.readUInt32LE(9);
    if (n > 65_536) throw damaged('This backup file is damaged.');
    const h = Buffer.alloc(n);
    fs.readSync(fd, h, 0, n, 13);
    return { header: JSON.parse(h.toString('utf8')) as BackupHeader, offset: 13 + n };
  } finally {
    fs.closeSync(fd);
  }
}

/** The backup needs its recovery key: on another computer, or made under an earlier recovery key. */
export class NeedsRecoveryKey extends Error {
  status = 400;
  needs_password = true;
  needs_recovery = true;
  recovery_id: string | null;
  constructor(message: string, id: string | null) {
    super(message);
    this.recovery_id = id;
  }
}

/**
 * Unwrap a backup into `dest` (still encrypted, with the backup key) and return that key: this computer's backup key
 * when it is the one, else the backup key from the header, opened with the recovery key typed in.
 */
export function unwrapBackupFile(file: string, dest: string, keys: Keys | null, recoveryKey?: string | null): Buffer {
  const { header, offset } = readHeader(file);
  withFile(file, 'r', (fd) => withFile(dest, 'w', (out) => copyBytes(fd, offset, fs.statSync(file).size - offset, out)));
  const opens = (k: Buffer) => {
    try {
      openDb(dest, { key: k, readonly: true }).close();
      return true;
    } catch {
      return false;
    }
  };
  if (keys && opens(keys.backup)) return keys.backup;
  const id = header.recovery?.id ?? null;
  if (!header.recovery) {
    fs.rmSync(dest, { force: true });
    throw new Error('This backup was made by another Canon before it had a recovery key, so it can only be restored there.');
  }
  if (recoveryKey) {
    const k = openBackupKey(header.recovery.sealed, recoveryKey);
    if (k && opens(k)) return k;
    fs.rmSync(dest, { force: true });
    throw new NeedsRecoveryKey(`That is not the recovery key for this backup (it needs the one with ID ${id}).`, id);
  }
  fs.rmSync(dest, { force: true });
  throw new NeedsRecoveryKey(`This backup is from another Canon, or from before the recovery key was replaced. Enter the recovery key with ID ${id} to restore it.`, id);
}

/** The data folder's scratch files (below): what a crash may leave behind, removed when Canon starts. */
export const SCRATCH_RE = /^\.(backup|restore|restore-in|restore-out|part|upload)-[\w-]+\.db(-journal|-wal|-shm)?$/;
/** The data folder's scratch files for backups and restores (never inside the backup folder). */
let scratchCount = 0;
export const scratch = (dir: string, what: string) =>
  // unique within this process too: several made in the same millisecond (a package's parts) must not share a name
  path.join(dir, `.${what}-${process.pid}-${Date.now()}-${++scratchCount}-${crypto.randomBytes(4).toString('hex')}.db`);

// ---------------------------------------------------------------- the backup package (0.19.3)
//
// One file holds everything a restore needs, so a backup in Google Drive is a complete one:
//   CANONENC3 | header length (4 bytes) | header (JSON) | part | part | …
// The header lists the parts — the database first, then each archived year — with their size and SHA-256 (a damaged
// or cut-short file is refused), and carries the backup key locked with the recovery key, as single-file backups do.
// Each part is an SQLCipher database encrypted with the backup key.

export interface PackagePart { name: string; kind: 'database' | 'archive'; size: number; sha256: string }
export interface PackageHeader {
  v: 3;
  made_at: string;
  /** the Canon version that made it, and its database version */
  canon: string;
  schema: number;
  recovery: { id: string; sealed: string } | null;
  parts: PackagePart[];
}
export interface PackageSource { name: string; kind: PackagePart['kind']; src: string; key: Buffer | null }

/** Write a package: each source copied into the data folder, re-keyed to the backup key, then written in. */
export function writePackage(sources: PackageSource[], dest: string, keys: Keys, meta: { canon: string; schema: number }, recovery = backupKeyForRecovery()) {
  const work = path.dirname(config.dbPath);
  const made: { part: PackagePart; file: string }[] = [];
  try {
    for (const s of sources) {
      const file = scratch(work, 'part');
      made.push({ part: { name: s.name, kind: s.kind, size: 0, sha256: '' }, file });
      keyedCopy(s.src, s.key, file, keys);
      const { size, sha256 } = measured(file);
      Object.assign(made[made.length - 1].part, { size, sha256 });
    }
    const header = Buffer.from(JSON.stringify({
      v: 3, made_at: new Date().toISOString(), canon: meta.canon, schema: meta.schema, recovery, parts: made.map((m) => m.part),
    } satisfies PackageHeader));
    writeParts(dest, PACKAGE, header, made.map((m) => ({ file: m.file, size: m.part.size, sha256: m.part.sha256 })));
  } finally {
    for (const m of made) fs.rmSync(m.file, { force: true });
  }
}

export function readPackageHeader(file: string): { header: PackageHeader; offset: number } {
  const fd = fs.openSync(file, 'r');
  try {
    const head = Buffer.alloc(13);
    fs.readSync(fd, head, 0, 13, 0);
    if (!head.subarray(0, 9).equals(PACKAGE)) throw new Error('Not a Canon backup package.');
    const n = head.readUInt32LE(9);
    if (n > 1_048_576) throw damaged('This backup file is damaged.');
    const h = Buffer.alloc(n);
    fs.readSync(fd, h, 0, n, 13);
    const header = JSON.parse(h.toString('utf8')) as PackageHeader;
    if (header.v !== 3 || !Array.isArray(header.parts) || header.parts[0]?.kind !== 'database') throw damaged('This backup file is damaged.');
    for (const p of header.parts) {
      if (!/^canon(-archive-\d{4})?\.db$/.test(p.name) || !Number.isSafeInteger(p.size) || p.size < 0 || !/^[0-9a-f]{64}$/.test(p.sha256)) throw damaged('This backup file is damaged.');
    }
    return { header, offset: 13 + n };
  } finally {
    fs.closeSync(fd);
  }
}

/**
 * Unpack a package into the data folder: each part checked against its SHA-256 and opened with the backup key —
 * this computer's, else the one locked with the recovery key typed in. The parts stay encrypted with the backup key;
 * the caller re-keys them and removes them.
 */
export function unwrapPackage(file: string, keys: Keys | null, recoveryKey?: string | null): { key: Buffer; header: PackageHeader; database: string; archives: { name: string; file: string }[] } {
  const { header, offset } = readPackageHeader(file);
  const work = path.dirname(config.dbPath);
  const total = fs.statSync(file).size;
  if (offset + header.parts.reduce((n, p) => n + p.size, 0) !== total) throw damaged('This backup file is damaged or incomplete (its size is not what it says).');
  const out: { part: PackagePart; file: string }[] = [];
  const fd = fs.openSync(file, 'r');
  try {
    let at = offset;
    for (const p of header.parts) {
      const f = scratch(work, 'restore-in');
      out.push({ part: p, file: f }); // before it is written: a disk that fills half way leaves nothing behind
      const got = withFile(f, 'w', (to) => copyBytes(fd, at, p.size, to));
      at += p.size;
      if (got !== p.sha256) {
        throw damaged(`This backup file is damaged (${p.name} doesn't match its checksum).`);
      }
    }
  } catch (e) {
    for (const o of out) fs.rmSync(o.file, { force: true });
    throw e;
  } finally {
    fs.closeSync(fd);
  }
  const opens = (k: Buffer) => {
    try {
      openDb(out[0].file, { key: k, readonly: true }).close();
      return true;
    } catch {
      return false;
    }
  };
  const done = (key: Buffer) => ({ key, header, database: out[0].file, archives: out.slice(1).map((o) => ({ name: o.part.name, file: o.file })) });
  if (keys && opens(keys.backup)) return done(keys.backup);
  const fail = (e: Error): never => {
    for (const o of out) fs.rmSync(o.file, { force: true });
    throw e;
  };
  const id = header.recovery?.id ?? null;
  if (!header.recovery) return fail(new Error('This backup was made by another Canon before it had a recovery key, so it can only be restored there.'));
  if (!recoveryKey) return fail(new NeedsRecoveryKey(`This backup is from another Canon, or from before the recovery key was replaced. Enter the recovery key with ID ${id} to restore it.`, id));
  const k = openBackupKey(header.recovery.sealed, recoveryKey);
  if (!k || !opens(k)) return fail(new NeedsRecoveryKey(`That is not the recovery key for this backup (it needs the one with ID ${id}).`, id));
  return done(k);
}
