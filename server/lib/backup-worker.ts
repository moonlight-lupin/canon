// The worker thread of lib/backup-job.ts: does one job, answers, and ends.
import { parentPort, workerData } from 'node:worker_threads';
import { runBackupJob, type BackupJob } from './backup-job.ts';

/** Buffers arrive in a worker as plain byte arrays: made Buffers again. */
const revive = (v: unknown): unknown => {
  if (v instanceof Uint8Array) return Buffer.from(v.buffer, v.byteOffset, v.byteLength);
  if (Array.isArray(v)) return v.map(revive);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, revive(x)]));
  return v;
};

try {
  const result = runBackupJob(revive(workerData) as BackupJob);
  parentPort!.postMessage({ ok: true, result });
} catch (e) {
  parentPort!.postMessage({ ok: false, error: (e as Error).message, code: (e as { code?: string }).code });
}
