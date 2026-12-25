// Making a backup (or converting an old plain copy) as one job (0.22.0 audit). The job reads the database through a
// connection of its own, so it can run in a worker thread while Canon goes on answering everyone; a restore and
// Encrypt now, which need the data to hold still, run the same job in place. Everything is copied in pieces: a job
// needs the same little memory whatever the size of the database.
import fs from 'node:fs';
import path from 'node:path';
import { Worker } from 'node:worker_threads';
import { config } from '../config.ts';
import { encryptFile } from './backup-crypto.ts';
import { flushFile, intact, isPackage, readHeader, scratch, unwrapBackupFile, unwrapPackage, vacuumCopy, writeBackupFile, writePackage, type PackageSource } from './backup-file.ts';
import { openDb, rekeyDb } from './sqlite.ts';
import type { Keys, SealedRecovery } from './keys.ts';

export type BackupJob =
  /** an encrypted Canon's backup: the database and the archived years in one package */
  | { kind: 'package'; dest: string; sources: PackageSource[]; keys: Keys; meta: { canon: string; schema: number }; recovery: SealedRecovery | null }
  /** a Canon not encrypted yet: a plain copy, or one encrypted with the backup password */
  | { kind: 'copy'; dest: string; src: string; password: { salt: Buffer; key: Buffer } | null }
  /** a plain backup made before the database was encrypted, put into the backup format */
  | { kind: 'wrap'; dest: string; src: string; keys: Keys; as: 'database' | 'archive'; recovery: SealedRecovery | null }
  /** a plain copy encrypted where it is */
  | { kind: 'rekey'; src: string; key: Buffer }
  /** a backup opened and read through, to see that it would restore (0.23.0); nothing is kept of it */
  | { kind: 'check'; src: string; keys: Keys | null; schema: number };

/** What a backup that opens holds. */
export interface BackupCheck { made_at: string; members: number; services: number; archives: number }

/** Open a backup as a restore would, and read every page of what is in it. Throws, saying why, when it wouldn't restore. */
function checkBackup(job: { src: string; keys: Keys | null; schema: number }): BackupCheck {
  const parts: string[] = [];
  try {
    let key: Buffer;
    let made_at: string;
    if (isPackage(job.src)) {
      const u = unwrapPackage(job.src, job.keys);
      parts.push(u.database, ...u.archives.map((a) => a.file));
      key = u.key;
      made_at = u.header.made_at;
    } else {
      made_at = readHeader(job.src).header.made_at;
      const f = scratch(path.dirname(config.dbPath), 'restore-in');
      parts.push(f);
      key = unwrapBackupFile(job.src, f, job.keys);
    }
    for (const f of parts) if (!intact(f, key)) throw new Error('This backup is damaged: SQLite finds errors in it.');
    const d = openDb(parts[0], { key, readonly: true });
    try {
      if ((d.pragma('user_version', { simple: true }) as number) > job.schema) throw new Error('This backup was made by a newer version of Canon. Update Canon first, then restore it.');
      const count = (table: string) => (d.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;
      return { made_at, members: count('people'), services: count('services'), archives: parts.length - 1 };
    } finally {
      d.close();
    }
  } finally {
    for (const f of parts) for (const x of ['', '-wal', '-shm']) fs.rmSync(f + x, { force: true });
  }
}

export function runBackupJob(job: BackupJob): BackupCheck | void {
  if (job.kind === 'check') return checkBackup(job);
  if (job.kind === 'package') return writePackage(job.sources, job.dest, job.keys, job.meta, job.recovery);
  if (job.kind === 'wrap') return writeBackupFile(job.src, null, job.dest, job.keys, job.as, job.recovery);
  if (job.kind === 'rekey') {
    const d = openDb(job.src);
    try {
      rekeyDb(d, job.key);
    } finally {
      d.close();
    }
    return;
  }
  // a plain copy only for as long as it takes to encrypt it, in the data folder (not the backup folder)
  const tmp = job.password ? scratch(path.dirname(config.dbPath), 'backup') : `${job.dest}.tmp`;
  try {
    fs.rmSync(tmp, { force: true });
    vacuumCopy(job.src, null, tmp);
    if (!intact(tmp, null)) throw new Error('The backup could not be read back after it was written.');
    if (job.password) encryptFile(tmp, job.dest, job.password);
    else {
      flushFile(tmp);
      fs.renameSync(tmp, job.dest);
    }
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

/** The same in a worker thread. */
export function runBackupJobAside(job: Extract<BackupJob, { kind: 'check' }>): Promise<BackupCheck>;
export function runBackupJobAside(job: BackupJob): Promise<void>;
export function runBackupJobAside(job: BackupJob): Promise<BackupCheck | void> {
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL('./backup-worker.ts', import.meta.url), { workerData: job });
    let answered = false;
    w.once('message', (r: { ok: boolean; result?: BackupCheck; error?: string; code?: string }) => {
      answered = true;
      if (r.ok) resolve(r.result);
      else reject(Object.assign(new Error(r.error), r.code ? { code: r.code } : {}));
    });
    w.once('error', reject);
    w.once('exit', () => {
      if (!answered) reject(new Error('The backup stopped before it was finished.'));
    });
  });
}
