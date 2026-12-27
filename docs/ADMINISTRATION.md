# Running Canon

For whoever looks after the computer Canon runs on. Everything a church office uses day to day is in Canon's **Settings**, and is explained in the [user guide](guide/en.md).

## Configuration

Environment variables are optional overrides:

| Variable | Default | Purpose |
|---|---|---|
| `CANON_PORT` | `3000` | HTTP port. On Windows, put e.g. `set CANON_PORT=5018` in a file `canon.local.bat` next to `start-canon.bat`; on a Mac, `export CANON_PORT=5018` in `canon.local.sh` next to `start-canon.command`. It is read at start-up and is not part of the repository. |
| `CANON_HOST` | `0.0.0.0` | Interface to listen on. The default lets the office network reach Canon. |
| `CANON_DB` | `data/canon.db` | The SQLite database file. Archives (`archives/`) and pre-upgrade copies (`pre-upgrade/`) sit next to it. |
| `CANON_PUBLIC_URL` | — | Forces the public address. Normally set in Settings → Church instead. |
| `CANON_TRUST_PROXY` | — | Honours `X-Forwarded-*` from a proxy on this computer, or beside Canon in Docker (Cloudflare Tunnel, Caddy). Automatic once a public address is set. A proxy on another computer: see [Proxies](#a-tunnel-or-proxy-in-front-of-canon). |
| `CANON_KEY_FILE` | — | A file (at least 32 bytes, e.g. a Docker secret) that locks Canon's encryption keys, kept outside the data folder. See [Encryption](#encryption). |
| `CANON_ENCRYPT` | — | `0` keeps a **new** database plain (not recommended). An existing database is never changed by it. |
| `CANON_TEST_COPY` | — | `1` for a test copy of the church's data: no e-mail is sent, and Google Drive and the backup storage are left alone; a banner says so. See [DOCKER.md](DOCKER.md#a-test-copy-of-the-churchs-data). |

**Security headers.** Canon sends a Content-Security-Policy with every page (0.20.1): scripts run only from Canon itself (never inline or from another site), nothing is loaded from elsewhere, and another site can't show Canon inside a frame of its page. A proxy in front of Canon (Cloudflare, Caddy, nginx) should pass it on unchanged, not replace it with one of its own. The visitor form, the AI sign-in page and uploaded files keep stricter policies of their own.

### A tunnel or proxy in front of Canon

Canon counts wrong passwords by the visitor's address, so it must know whose word to take for that address:
- **On the same computer as Canon, or in the same Docker network** (the compose file's tunnel): nothing to set.
- **Canon in Docker, the proxy on the same computer but outside Docker** (from 0.22.0): enter the address of Docker's gateway, as for another computer (below). Seen from inside Docker, the gateway may stand for the proxy or for anyone on the office network, so it is only believed when you say so. The Security checklist names the address. On a computer where port 3000 is also open to the office network, close it (`CANON_HTTP_BIND=127.0.0.1`) when you do this.
- **Docker Desktop** (Windows, Mac) shows everyone who comes to port 3000 as one address. They then share one, wider limit for wrong passwords. Visitors through the compose file's tunnel are told apart.
- **On another computer** (from 0.22.0): enter its IP address in Settings → Church → Public address → **The tunnel or proxy runs on another computer**. Before 0.22.0 any address on the local network was believed, so someone on the church's Wi-Fi could pretend to be a new visitor with every guess. Until it is listed, everyone who comes through that proxy counts as one visitor; Settings → Security & privacy → **Security checklist** says when that happens.
- The proxy must **write** `X-Forwarded-For` (or add the visitor's address at its end), not pass on only what the visitor sent. Cloudflare Tunnel, Caddy, and nginx with `$proxy_add_x_forwarded_for` do.

### http on the office network

The address on the office network (`http://<computer>:3000`) is not encrypted: someone on the same network who can listen in could read passwords and pages. So:
- keep Canon off the guests' Wi-Fi: use a separate network for the office, or
- let everyone use the public https address, also at church. Canon then tells browsers to use https only at that address (HSTS, from 0.22.0). This is by name: if the office opens `http://` with the same name and port 3000, those browsers stop accepting it, so use the computer's own name or address there. To close the plain address altogether, set `CANON_HOST=127.0.0.1` (in Docker `CANON_HTTP_BIND=127.0.0.1`): only this computer and its tunnel then reach Canon.

### One Canon per data folder

From 0.22.0 Canon holds its data folder while it runs, and a second Canon on the same folder refuses to start. Keep the data folder on a disk of the computer itself: not on a network share and not in a folder that OneDrive, Dropbox or the like keeps in step (they copy a database half-written). Backups are what belongs there.

### An administrator who can't sign in

With another administrator: Settings → User accounts → **Reset password**. With none, on the computer Canon runs on (Canon may go on running), in the Canon folder:

```bash
npm run reset-admin -- <username>
docker compose exec --user node canon npm run reset-admin -- <username>   # Docker
```

It shows a new password once, turns two-step sign-in off for that account, signs it out everywhere and disconnects its AI assistants. It is noted in the change log.

### In the background on Windows

Canon can run without a window, starting when the computer starts (before anyone signs in) and starting again if it stops by itself. Its icon by the clock shows that it is running and the address other computers use.

1. Sign in to the office PC as the account Canon should run as (normally the office's own account).
2. Open PowerShell **as administrator** (right-click **Start** → **Terminal (Admin)**), go to the Canon folder and run:
   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts\windows-task.ps1 install
   ```
   If the office account isn't an administrator and an administrator's account approves the prompt, name the office account: `… install -User OFFICE-PC\Office`.
3. Windows asks for that account's password once, so Canon can run while nobody is signed in. The password goes to Windows only; Canon does not keep it. (An account without a password can't be used; give it one first.)
4. Close the old "Canon server" window if it is still open. Running both doesn't work: they would want the same port.

What it sets up:
- a Task Scheduler task **Canon**: at start-up, runs `start-canon.bat` without a window or pauses, as that account; if it fails, it is started again every minute;
- **Canon** in the Start menu and in Startup, for every account on the PC: the icon by the clock. Only the account Canon runs as (and administrators) can start or stop it from the icon; for others it just shows whether Canon is running. Windows 11 first puts new icons under **^**; to keep it in view, drag it onto the taskbar, or turn it on in Settings → Personalisation → Taskbar → Other system tray icons.

The icon: green dot = running, grey = not running. Click it to open Canon. Right-click it for:
- the address for other computers (click to copy);
- **Start Canon** (when it isn't running);
- **Exit**: stops Canon properly (requests already running finish, the database is closed) and closes the icon. Opening **Canon** from the Start menu, or restarting the computer, starts it again.

Exit asks Canon through a token in `data\run\` that only the account running Canon (and administrators) can read, and only from the PC itself; nobody on the network can stop Canon this way.

From PowerShell (no administrator needed, except to install or uninstall):

```powershell
powershell -ExecutionPolicy Bypass -File scripts\windows-task.ps1 status     # the task, Canon, the icon
powershell -ExecutionPolicy Bypass -File scripts\windows-task.ps1 restart    # after an update
powershell -ExecutionPolicy Bypass -File scripts\windows-task.ps1 stop       # or start
powershell -ExecutionPolicy Bypass -File scripts\windows-task.ps1 uninstall  # as administrator: back to start-canon.bat
```

What Canon does is written to `data\logs\` as before (`launcher.log` for restarts). In the background Canon never gives up: after 10 quick restarts it waits five minutes and tries again. Ctrl+C in the window, and `docker stop`, also stop Canon properly now.

From 0.19.4 `start-canon.bat` and `start-canon.command` hand over to **`scripts/launcher.mjs`**, which prepares Canon (Node.js check, dependencies, web app, the Bible on the first start), starts it, starts it again after an error, and installs updates (below). The batch file does that on a single line, so that an update can replace it while it runs.

### Updates from inside Canon

About Canon → **Updates** (administrators) checks GitHub's latest release (once a day when **Check once a day** is on; the request carries nothing about the church) and installs it with **Update now…**:
1. Canon makes a backup (if it can't, it doesn't update);
2. it gets the release: in a **git clone**, `git fetch` of the release's tag and a fast-forward to it (a copy with changes or commits of its own is refused, with what to do); in a **download** (the ZIP, unpacked), the release's archive from GitHub, written over the folder — never `data/`, `backups/`, `canon.local.*`, `node_modules/` or `dist/`. Replaced files are kept in `.canon-update/previous/` until the next update;
3. it stops with exit code 75; the launcher installs the new dependencies, rebuilds the web app and starts the new version, which upgrades the database as usual (a copy in `data/pre-upgrade/`);
4. if the new version can't be prepared (e.g. no internet for `npm install`), the launcher puts the previous files back and starts the previous version; About Canon says what happened.

Only a Canon started by the launcher can update itself (else nothing would start it again). `npm run dev` and Docker only check. The checks and installs are in the change log.

### On a Mac

`start-canon.command` does what `start-canon.bat` does, in a Terminal window:
- **The first time:** macOS blocks a script downloaded from the internet. Right-click it, choose **Open**, then **Open** again; after that a double-click is enough.
- **Firewall:** when macOS asks whether `node` may accept incoming connections, choose **Allow**, or other computers can't reach Canon. It can be changed later in System Settings → Network → Firewall → Options.
- **Sleep:** the launcher runs Canon under `caffeinate`, so the Mac doesn't sleep while Canon is running (the screen still can). Closing a laptop's lid still sleeps it.
- **Starting with the Mac:** add `start-canon.command` to System Settings → General → Login Items.
- Node.js from nodejs.org or from Homebrew both work.

## The first administrator

A new Canon (no accounts yet) prints a one-time **setup code** when it starts: in its window (`start-canon.bat`, `start-canon.command`), in its log (`data/logs/`; Docker: `docker compose logs canon`), and in `data/run/setup-code.txt`, which only the account Canon runs as can read. The first screen asks for it, so only someone who can see where Canon runs can make the first administrator — not whoever reaches a new Canon first over the network. The code stays the same across restarts until Canon is set up; then the file is removed. Ten wrong codes from one address within 15 minutes, and that address waits.

## Encryption

From 0.19.0 Canon encrypts the church's data on the computer it runs on (SQLCipher format, AES-256):
- **The database** (`data/canon.db`), the copies kept before upgrades (`data/pre-upgrade/`) and the archived years (`data/archives/`), with the **database key**.
- **Backups**, with a separate **backup key**: a backup copied to a USB drive or Google Drive and the live database never share a secret. From 0.19.3 each backup is one **package**: the database and every archived year in one file (each part with its SHA-256, so a damaged or cut-short file is refused), so a single Drive copy restores everything.
- Both keys are random and kept in **`data/keys.json`**, locked to this computer:
  - **Windows**: DPAPI, with the Windows account Canon runs as. Another account, or the file copied elsewhere, can't open them. Install the background task (above) as the same account that encrypted the data, or Canon starts locked.
  - **macOS**: the login keychain.
  - **Linux and Docker**: with `CANON_KEY_FILE` when it is set (a secret kept outside the data volume), else only by the file's permissions — then anyone who can read the data folder can read the keys too.
- **The recovery key** (eight groups of five, shown once at setup with a QR code to print) locks the same two keys a second time. Canon never stores it. With it:
  - Canon opens on a new computer, or after the Windows account changed: Canon starts **locked** and shows one page, on the computer itself only, asking for it; then it locks the keys to this computer again. Where no browser on that computer can reach the page (Docker, a server without a desktop): `npm run unlock -- <recovery key>`, then start Canon.
  - Any backup restores anywhere: each backup carries its backup key locked with the recovery key current when it was made, and names that key's ID.
  - A new recovery key (Settings → Security & privacy, password asked again) replaces the old one for the database; older backups keep needing the one they name.
- **A plain `canon.db` beside `keys.json` is refused**: Canon won't start, and says the database file has been replaced. Only an encryption that was interrupted leaves a plain database next to its keys (Canon marks that with the database key itself), so anything else was put there — possibly to have Canon issue a recovery key for the real keys. Restore the newest backup; if the file really is the church's database, move `keys.json` aside first.
- **`keys.json` is readable by Canon's account only** (on Windows Canon sets its permissions so; elsewhere mode 600).
- **Keep `keys.json` with `canon.db`.** Copying or moving the data folder, take both. Without `keys.json` the database can't be opened, even with the recovery key — restore the newest backup instead (the backups carry what they need).
- **`keys.json` missing or damaged**: Canon doesn't start, says so, and changes nothing; it never makes new keys for an encrypted database. Put `keys.json` back from a copy of the data folder. Without one, restore the newest backup with `npm run restore-backup -- <file> <recovery key>` (below): move the damaged `keys.json` aside first.
- **A database from before 0.19.0** stays plain until an administrator presses **Encrypt now…** (a red banner on every page) and enters their password again. Canon makes a backup, encrypts the database in place, shows the recovery key, then, in the background, encrypts the plain copies it holds (backups in the backup folder and its `archives/`, `data/pre-upgrade/`, `data/archives/`) and removes the plain originals. Other database files in those folders are listed and left alone. Copies it couldn't do then (a drive unplugged, a file in use) stay listed under Settings → Security & privacy → Encryption, with **Encrypt them now**. A test copy (`CANON_TEST_COPY=1`) never converts its backup folder, which may be the real Canon's. Scratch files a crash leaves behind are removed when Canon starts.
- **Two-step sign-in secrets** (0.19.9) are kept sealed in the database with a key made from the backup key, so a decrypted copy of the database alone can't make anyone's codes. A backup restored on another computer has them sealed again with that Canon's key (in Settings → Backups, and by `npm run restore-backup`). A Canon that isn't encrypted keeps them in plain until **Encrypt now**.
- **Disk encryption** (BitLocker, FileVault) is still worth having: deleted plain files can stay on the disk until overwritten, and it protects everything else on the computer.

## Backups

Backups are set up in **Settings → Backups**. From the command line, `npm run backup` is safe while Canon is running:

```bash
npm run backup                      # → backups/canon-YYYY-MM-DD-HHMM.db
npm run backup -- D:\CanonBackups   # to a USB drive or synced folder
```

Backups of an encrypted Canon are always encrypted (`.db.enc`, with the backup key; see [Encryption](#encryption)), and from 0.19.3 carry the archived years inside the same file. Before 0.19.0 — and while a database isn't encrypted yet — a backup password (Settings → Backups → Encryption) encrypts them instead (AES-256-GCM; the key in `data/backup-key.json`, never inside a backup). To restore a backup by hand — Canon stopped, because it won't start, or on a new computer after the old one was lost:

```bash
npm run restore-backup -- D:\CanonBackups\canon-2026-01-04-0900.db.enc
```

It opens the backup (this computer's keys; for a backup from another computer, add its **recovery key** after the file name — or, for a backup from before 0.19.0, its backup password), checks it, gives it this Canon's own key, sets the database there was aside in `data/pre-restore/`, and brings back the archived years: a package's own (the ones here are set aside in `data/pre-restore/` first), or, for an older backup, those found next to it (its `archives/` folder) that this Canon doesn't have. On a computer with no keys yet it makes new ones and shows their new recovery key once: print it. Then start Canon. (Don't copy a backup over `canon.db` yourself: an encrypted Canon refuses a plain database beside its keys, on purpose.)

`npm run decrypt-backup -- <file> [recovery key]` still writes a plain copy of a backup (a package's archived years in `<name>-archives/`), for looking into it elsewhere — keep it away from synced folders and delete it afterwards.

Archive files are copied with every backup. To restore by hand, or to update Canon and go back, see [UPGRADING.md](UPGRADING.md). For Docker, see [DOCKER.md](DOCKER.md).

**When backups fail** (from 0.22.0): administrators see a banner on every page, and get an e-mail after the second failure in a row; the reason is also in `data/logs/`. Canon waits longer between tries while they fail.

**What a restore ends**: every sign-in (except the administrator's who restores in Settings) and every AI assistant's connection, also with `npm run restore-backup`: accounts removed since the backup would otherwise come back signed in.

### Google Drive

Canon can also send each encrypted backup to the church's Google Drive. Setup is in the user guide, under "Backups to Google Drive" (Help → Guide in Canon, or `docs/guide/en.md#google-drive`). In short:
- **Google's side:** the church makes its own Google Cloud project with the Google Drive API on, and an OAuth client of type **TV and Limited Input devices**. The app should be published **In production**, because a Testing app's sign-in expires after 7 days.
- **Canon's side:** the client goes into Settings → Backups → Google Drive, and someone connects with a code at google.com/device. There's no redirect URI, so this works behind NAT and in Docker.

How it works:
- **Permission:** the scope is `drive.file`. Canon can see and delete only the files it created, in a "Canon backups" folder.
- **What is sent:** only `.db.enc` backups. The newest N are kept there.
- **When:** uploads happen in the server after **Back up now** and automatic backups. A backup made with `npm run backup` (which does not load Canon) is sent at the next half-hourly check.
- **Restores:** the connection is kept across restores, like the backup folder.
- **What is stored:** the client secret and Google's refresh token are in the database (settings key `_gdrive`).
- **Network:** Canon needs outbound HTTPS to `oauth2.googleapis.com` and `www.googleapis.com`.

### Backup storage (S3)

Canon can also send each backup of an encrypted Canon to a bucket (0.23.0): Amazon S3, Cloudflare R2, Backblaze B2, DigitalOcean Spaces, or an own server such as MinIO. The steps are in the user guide, under "Backups to a storage bucket" (`docs/guide/en.md#backup-storage`).

- **The key** needs three rights on this one bucket: list it, read files, write files. Canon never sends a delete. For Amazon, a policy for an IAM user (put your own bucket's name in):

```json
{
  "Version": "2012-10-17",
  "Statement": [
    { "Effect": "Allow", "Action": "s3:ListBucket", "Resource": "arn:aws:s3:::church-backups" },
    { "Effect": "Allow", "Action": ["s3:GetObject", "s3:PutObject"], "Resource": "arn:aws:s3:::church-backups/canon/*" }
  ]
}
```

- **Writing can also replace a file.** Turn on versioning, or an object lock, so that a stolen key can't spoil the copies there. If the provider's keys can always delete, this matters more.
- **Old copies** are removed by the storage's own lifecycle rule. With versioning on, let the rule remove old versions too.
- **Names:** `canon-<date>-<time>-<8 characters>.db.enc`, where the last part comes from the file's SHA-256. Two Canons sharing a folder never overwrite each other's copies, but give each its own folder all the same: "the newest" may otherwise be the other one's.
- **When:** after **Back up now** and automatic backups. A backup made with `npm run backup`, or one that didn't arrive, is sent at a later half-hourly check. One file goes in one request, up to 5 GB.
- **Address:** `https://` only, except for a server on the church's own network (a private address, or a name such as `minio` or `nas.local`). Canon signs its requests (AWS Signature Version 4), so the secret key is never sent, and it follows no redirects.
- **What is stored:** the address, bucket, key ID and secret key are in the database; the secret key is also sealed with Canon's own keys. The connection belongs to the computer and is kept when a backup is restored.
- **Restoring without Canon running:** download the file from the storage, then `npm run restore-backup -- <file> <recovery key>`.

## Connecting Claude (MCP)

1. **Settings → AI / MCP:** enable the server and choose each module's access. By default, members are hidden and contact details are redacted.
2. claude.ai needs a public **https** address. Run a tunnel, for example [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/) (`cloudflared tunnel --url http://localhost:3000`). Paste its address into **Settings → Church → Public address**, press **Check**, then **Save**.
3. In claude.ai, go to **Settings → Connectors → Add custom connector** and paste `https://<your-host>/mcp`. Leave the client ID blank, then sign in with a Canon account and approve.
4. Connected agents and the activity log are listed under Settings → AI / MCP, where each one can be revoked.

For each module, an agent's access is the most restrictive of three things:
- the administrator's module setting;
- the token's scope (`canon:read` or `canon:write`);
- the signed-in user's role. A viewer only ever gets read access, and never personal details.

Tools an agent may not use never appear in its tool list, and `canon_whoami` tells an agent who it acts for and what it may do. Batch tools (`canon_edit_order`, `canon_update_rota`, …) apply all or nothing. Agents can't send e-mail, delete people, or see accounts, settings or OAuth data. Every call is logged, with argument names but not the personal data itself.

The [agent handbook](AGENT-PLAYBOOKS.md) describes the tools and playbooks; the server also offers it as the resource `canon://guide/agents`. The [Claude skill](../skills/README.md) packages it for claude.ai and Claude Code; AI apps that support the MCP Skills extension get it over the connection, without installing anything (Claude Code and the Claude app, from Canon 0.25.0).

Canon answers two generations of MCP at the same address: 2026-07-28, and 2025-11-25 and before. The app chooses; what it may do is the same.
