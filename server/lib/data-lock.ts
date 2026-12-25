// One Canon per data folder (0.22.0 audit). Two on the same database undo each other's settings, and the second one
// sweeps away files a restore of the first is using. While Canon runs it holds a lock on run/canon.lock — a lock of
// the operating system's, taken through SQLite, so it is gone the moment Canon is, however it ended (a power cut, a
// kill, a container removed), and another container on the same volume sees it too. `npm run restore-backup` asks the
// same lock whether Canon is running.
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3-multiple-ciphers';
import { config } from '../config.ts';

const lockFile = () => path.join(path.dirname(config.dbPath), 'run', 'canon.lock');
let held: Database.Database | null = null;

/**
 * Take the data folder, waiting up to `waitMs` for a Canon that is just stopping. False when another program has it.
 * A folder where locks don't work (some network shares) is not a reason to refuse to start: it is said, and Canon goes on.
 */
export function holdDataFolder(waitMs = 0): boolean {
  if (held) return true;
  let d: Database.Database | null = null;
  try {
    fs.mkdirSync(path.dirname(lockFile()), { recursive: true });
    d = new Database(lockFile(), { timeout: waitMs });
    d.exec('BEGIN EXCLUSIVE');
    held = d;
    return true;
  } catch (e) {
    d?.close();
    if (/^SQLITE_BUSY/.test(String((e as { code?: string }).code))) return false;
    console.warn(`Canon could not lock its data folder (${(e as Error).message}): make sure only one Canon uses it.`);
    return true;
  }
}

export function releaseDataFolder() {
  held?.close();
  held = null;
}
