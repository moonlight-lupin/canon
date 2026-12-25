// Making a backup (or converting an old plain copy) as one job (0.22.0 audit). The job reads the database through a
// connection of its own, so it can run in a worker thread while Canon goes on answering everyone; a restore and
// Encrypt now, which need the data to hold still, run the same job in place. Everything is copied in pieces: a job
// needs the same little memory whatever the size of the database.
import fs from 'node:fs';
import path from 'node:path';
import { Worker } from 'node:worker_threads';
import { config } from '../config.ts';
import { encryptFile } from './backup-crypto.ts';
import { flushFile, intact, scratch, vacuumCopy, writeBackupFile, writePackage, type PackageSource } from './backup-file.ts';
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
  | { kind: 'rekey'; src: string; key: Buffer };

export function runBackupJob(job: BackupJob) {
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
export function runBackupJobAside(job: BackupJob): Promise<void> {
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL('./backup-worker.ts', import.meta.url), { workerData: job });
    let answered = false;
    w.once('message', (r: { ok: boolean; error?: string; code?: string }) => {
      answered = true;
      if (r.ok) resolve();
      else reject(Object.assign(new Error(r.error), r.code ? { code: r.code } : {}));
    });
    w.once('error', reject);
    w.once('exit', () => {
      if (!answered) reject(new Error('The backup stopped before it was finished.'));
    });
  });
}
