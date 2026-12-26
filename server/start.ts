// Canon itself, once its database can be opened (server/index.ts checks the keys first).
import { config } from './config.ts';
import { createApp } from './app.ts';
import { seed } from './seed/index.ts';
import { publicUrl } from './lib/public-url.ts';
import { startBackupScheduler, stopSchedulers, sweepScratch } from './repo/backups.ts';
import { encryptArchives } from './repo/encryption.ts';
import http from 'node:http';
import { handleControl, onStop, stop, writeControlFile } from './lib/control.ts';
import { noteUpdateResult, setUpdateServer, startUpdateChecks, stopUpdateChecks } from './lib/updates.ts';
import { asSystem } from './lib/actor.ts';
import { announceSetupCode } from './lib/setup-code.ts';
import { sealTotpSecrets } from './lib/secret-field.ts';
import { db } from './db.ts';
import { upgradeMelodies } from './repo/melody-upgrade.ts';

// Ctrl+C in the window, closing it (SIGBREAK / SIGHUP on Windows), `docker stop` (SIGTERM): stop properly — also
// while the first start is still setting up (node as Docker's first process ignores signals nobody listens for)
let server: http.Server | null = null;
for (const sig of ['SIGINT', 'SIGTERM', 'SIGBREAK', 'SIGHUP'] as const) process.on(sig, () => (server ? stop(server, sig) : process.exit(0)));

await seed();
// melodies written for an earlier jpFun (before 0.25.1), in today's notation before anyone sees them
await asSystem(upgradeMelodies);
sweepScratch();
// two-step secrets kept in plain (before 0.19.9, or before this Canon was encrypted): sealed with its keys
const sealed = sealTotpSecrets(db);
if (sealed) console.log(`Two-step sign-in: ${sealed} secret${sealed === 1 ? '' : 's'} now kept encrypted.`);
// archived years still plain because Canon stopped right after Encrypt now
encryptArchives();
startBackupScheduler();
// an update the launcher has just prepared (or rolled back): noted for About Canon, and in the change log by "Canon"
asSystem(noteUpdateResult);
startUpdateChecks();
onStop(stopSchedulers);
onStop(stopUpdateChecks);

const app = createApp();
// the tray icon's Exit (POST /control/stop from this computer, with the token) is answered before the app sees it
server = http.createServer((req, res) => {
  if (!handleControl(server!, req, res)) app(req, res);
});
// a request that trickles in is let go: its headers within 20 seconds, the whole of it within five minutes (a backup
// uploaded to be restored from home may take that long), and only so many at once
server.headersTimeout = 20_000;
server.requestTimeout = 5 * 60_000;
server.maxConnections = 1000;
setUpdateServer(server);
server.listen(config.port, config.host, () => {
  writeControlFile();
  console.log(`Canon running on http://localhost:${config.port}`);
  if (publicUrl()) console.log(`Public URL (OAuth / MCP): ${publicUrl()}/mcp`);
  // a new Canon: the code to set it up, where only someone who can see Canon's window or log finds it
  announceSetupCode();
});
