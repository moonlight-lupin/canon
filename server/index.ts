// Canon's server. The log file first; then, when the database is encrypted, its keys: if this computer can't unlock
// them (another Windows account, a new computer), a page asks for the recovery key before anything else loads
// (lib/locked.ts). Then Canon itself (start.ts), loaded only now so nothing opens the database before its key is in hand.
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.ts';
import { startLogFile } from './lib/logfile.ts';
import { KeysDamagedError, KeysLockedError, loadKeys } from './lib/keys.ts';
import { serveLocked } from './lib/locked.ts';
import { holdDataFolder } from './lib/data-lock.ts';

// the log file next to the database (CANON_LOG=off to leave it out)
if (process.env.CANON_LOG !== 'off') {
  const version = (JSON.parse(fs.readFileSync(path.join(config.root, 'package.json'), 'utf8')) as { version: string }).version;
  startLogFile(path.join(path.dirname(config.dbPath), 'logs'), version);
}

// one Canon per data folder; one that is just stopping (a restart, an update) gets a few seconds
if (!holdDataFolder(10_000)) {
  console.error(`Another Canon is running on this data folder (${path.dirname(config.dbPath)}). Two on the same data undo each other's changes, so this one stops. Close the other one first, or give this one its own folder (CANON_DB).`);
  process.exit(1);
}

try {
  loadKeys();
} catch (e) {
  if (e instanceof KeysDamagedError) {
    console.error(e.message);
    process.exit(1);
  }
  if (!(e instanceof KeysLockedError)) throw e;
  await serveLocked(e.message);
}
await import('./start.ts');
