# Updating Canon

Updating Canon replaces its program files. Your data stays in `data/` (the database, archives and uploaded files), and is never part of an update. Canon upgrades the database itself the first time the new version starts, and keeps a copy of it as it was. An update can therefore always be undone.

What changed in each version: [CHANGELOG.md](../CHANGELOG.md).

## Supported versions

| | Supported |
|---|---|
| Node.js | 24 or newer (the current LTS). Older versions are refused at start, with a message. |
| Database | Any database from an earlier Canon is upgraded. A database from a *newer* Canon is refused unchanged: install that newer Canon again. |
| Backups | A backup from any earlier Canon can be restored; it is upgraded when restored. |

Tests run on Windows, macOS and Linux, on Node.js 24, for every change ([CI](../.github/workflows/ci.yml)); the Docker image is built and started for every change too, with a backup, `docker stop` and a restore ([Docker check](../.github/workflows/docker-check.yml)).

## Upgrading to 0.26.0

- **AI assistants with the Library at Read & write** can now also add sheet music in the conversation, and replace a scan after asking. If you don't want that, set the Library to **Read only** in Settings → AI / MCP. An AI app may need to be reconnected before it lists the two new tools.
- The database doesn't change, and going back to 0.25.6 needs nothing else.

## Upgrading to 0.25.6

- **Bulletins with melodies change:** a song's author and composer stand beside the melody's key instead of below the song. In a bulletin whose first language is Chinese, all songs' credits have Chinese labels (词, 曲, 曲调).
- The database doesn't change, and going back to 0.25.5 needs nothing else.

## Upgrading to 0.25.5

- **Bulletins with melodies change:** words under a melody's notes no longer print a second time below it, and the key and time signature stand above the notes. Look through such a bulletin before you print it. To keep the words below, tick **Print the words below a melody as well** in the bulletin template (built-in templates can't be edited: duplicate one first).
- The database doesn't change, and going back to 0.25.4 needs nothing else.

## Upgrading to 0.25.4

- Nothing to do. The database doesn't change, and going back to 0.25.3 needs nothing else.

## Upgrading to 0.25.3

- **Printed labels now have a border.** If you print on sticker sheets that are cut already, untick **Borders for cutting** on the print page once; Canon remembers it on that computer.
- The database doesn't change, and going back to 0.25.2 needs nothing else.

## Upgrading to 0.25.2

- An AI app may keep Canon's skill for an hour or more, so it can take a while, and a new chat, before it uses the new one. If you installed the skill by hand, install the new `skills/canon`.
- The database doesn't change, and going back to 0.25.1 needs nothing else.

## Upgrading to 0.25.1

- **Melodies with brackets are rewritten once**, the first time it starts, so they look and sound as they did. Canon's window or log says how many, and names any melody it kept as typed: open that one in its song and write a comma (an octave lower) or an apostrophe (an octave higher) after the notes.
- **Going back to 0.24.2:** rewritten melodies are fine there. A slur typed with parentheses in 0.25.1 is not: 0.24.2 would draw its notes an octave lower.
- Canon by hand: run `npm install --ignore-scripts` (the start scripts do it by themselves). The database's version doesn't change.

## Upgrading to 0.25.0

- **AI assistants that are connected stay connected.** Close and open the AI app once, so that it finds the newer MCP version.
- If you installed Canon's skill by hand in Claude Code, you can remove it once the app shows Canon's own (see [skills/README.md](../skills/README.md)); with both, Claude sees the same skill twice.
- Canon by hand: run `npm install --ignore-scripts` (the start scripts do it by themselves); the MCP library is a new one. The database doesn't change, so going back to 0.24.2 needs nothing else.

## Upgrading to 0.24.2

- **Two pages have new names:** Co-workers is now **Leaders & staff**, and Volunteers is now **Serving teams**. Nothing moves, and links to them still work.
- **Labels printed before this version** aren't known to Canon, so every book and asset starts under **Label not printed**. To clear the ones that have theirs, see "Only the new ones" in the guide's lending library part.
- The database gets two new columns; Canon does this itself and keeps a copy from before.

## Upgrading to 0.24.1

- **From 0.21.9 or older:** 0.22.0 to 0.24.0 were not released on their own, so read the parts for 0.22.0 to 0.24.0 below as well. On Docker, take the new `docker-compose.yml` too.
- If a backup over 30 MB didn't reach your S3-type storage, press **Back up now** after updating. The database doesn't change after 0.24.0.

## Upgrading to 0.24.0

- **If Templates is at Read & write for AI assistants** (Settings → AI / MCP), they can now also make slide and bulletin templates; they can't change yours. Set it to Read only if you don't want that.
- If you installed Canon's skill by hand, install the new one (`skills/canon`), or remove it if your AI app now gets the skill over the connection. The database doesn't change.

## Upgrading to 0.23.1

- **If you share sheet music with AI assistants** (Settings → AI / MCP → Library → Sheet music), its PDFs are now sent to them as well, as pictures. Turn sharing off there if the church may not copy the music in those PDFs.
- Canon by hand: run `npm install --ignore-scripts` (the start scripts do it by themselves); there is one new library. The database doesn't change.

## Upgrading to 0.23.0

- Nothing changes until an administrator connects a storage in Settings → Backups. The database doesn't change.
- **Before going back to an older version,** nothing is needed: it ignores the connection and sends nothing there.

## Upgrading to 0.22.1

- Every account keeps the role it has. The database doesn't change.
- **Before going back to an older version,** give each account that has several roles just one. An older Canon doesn't know several roles together and gives such an account no access, also an administrator's.

## Upgrading to 0.22.0

- **A tunnel or proxy on another computer** than Canon: enter that computer's IP address in Settings → Church → Public address (see [ADMINISTRATION.md](ADMINISTRATION.md#a-tunnel-or-proxy-in-front-of-canon)). On the same computer, or beside Canon in the same Docker network, there is nothing to do. **Canon in Docker with the proxy on the same computer but outside Docker** also needs an address entered: Settings → Security & privacy → **Security checklist** names it.
- **Docker:** take the new `docker-compose.yml` too. It limits Canon's memory to 2 GB (`CANON_MEM_LIMIT` changes it).
- The database gets one new column, for expense claims an AI assistant drafts. Canon does this itself and keeps a copy from before.

## Upgrading to 0.19.0: encryption

0.19.0 encrypts Canon's data. Upgrading changes nothing by itself: your database stays as it is, and administrators see a red banner, **The church's data is not encrypted**, until one of them presses **Encrypt now…**. Before you do:
- have a printer ready (or pen and paper): the recovery key is shown once;
- on Windows, encrypt while Canon runs as the account it will keep running as (the background task's account);
- know which plain copies you keep yourself outside Canon's folders: Canon lists the ones in its folders and leaves them alone.

## From inside Canon (0.19.4 and later; Windows PC or Mac)

An administrator opens **About Canon** (bottom of the sidebar) → **Updates** → **Update now…**. Canon makes a backup, gets the new version from GitHub and restarts; it installs what the new version needs and rebuilds, then upgrades the database (keeping a copy). It is unavailable for a minute or two. If the new version can't be prepared, Canon goes back to the version you had and says so. This needs Canon to have been started with `start-canon.bat` / `start-canon.command` (or the background task). A git copy with changes of its own, Docker, and versions before 0.19.4 are updated by hand, as below.

## Windows PC or Mac, by hand

1. **Make a backup.** Use Settings → Backups → **Back up now**, or `npm run backup` (safe while Canon is running).
2. **Stop Canon:** close the "Canon server" window. If Canon runs in the background (its icon by the clock), right-click the icon → **Exit**.
3. **Get the new version:**
   - with git: `git pull`;
   - with a download: unzip the new version *over* the Canon folder, replacing files. Do not delete the folder first. `data/`, `backups/`, `canon.local.bat` and `canon.local.sh` are not in the download, so they are kept.
4. **Start Canon:** double-click `start-canon.bat` (on a Mac, `start-canon.command`); in the background, open **Canon** from the Start menu. Before Canon starts, it:
   - checks the Node.js version;
   - installs new dependencies, if there are any;
   - rebuilds the web app, if it changed;
   - upgrades the database, first saving a copy in `data/pre-upgrade/` (the newest three are kept).
5. Check **About Canon** (bottom of the sidebar) for the new version number.

If something goes wrong at step 4, the window says what happened. An upgrade is made in steps. The step that fails is undone, the ones before it stay, and the next start goes on from there. To go back to the older Canon instead, use the copy from before the upgrade, in `data/pre-upgrade/`. In the background there is no window: see `data/logs/`.

## Docker

```bash
docker compose pull
docker compose up -d
```

(Built from the source instead: `git pull`, then `docker compose up -d --build`.)

The database is upgraded on start in the same way, with the copy in `data/pre-upgrade/` inside the data volume. See [DOCKER.md](DOCKER.md).

## Going back to the previous version

Undo an update only if the new version has a problem you can't wait to have fixed. Anything entered *after* the update is lost when you go back, so first note what was entered since.

1. Stop Canon.
2. Go back to the previous program files:
   - with git: `git checkout v0.10.7` (the version you had);
   - with a download: unzip the previous version over the folder.
3. Put the database back as it was before the update:
   - in `data/`, delete `canon.db`, `canon.db-wal` and `canon.db-shm`;
   - copy the file from `data/pre-upgrade/` made when you updated (for example `canon-v18-before-v20-20261005-093000.db`) to `data/canon.db`. Its name gives the versions and the time. If there are several for the same update (Canon was started more than once), take the **earliest** of them: it is the database as it was.
4. Start Canon.

If you skip step 3, the previous version refuses to start ("This database was made by a newer version of Canon"). This is deliberate: an older Canon would damage a newer database. Your data is not affected.

## Restoring a backup

Restore a backup in Settings → Backups → **Restore**. Canon saves a copy of the current data first. A backup from an older version is upgraded before it takes the current data's place: if that fails, nothing changes. Everyone else is signed out, and AI assistants have to be connected again.

If Canon will not start:

1. Stop Canon.
2. In the Canon folder: `npm run restore-backup -- <backup file>` (add the recovery key after the file name for a backup from another computer). It sets the database there was aside in `data/pre-restore/`, gives the backup this Canon's key, and brings back the archived years — the ones inside the backup (0.19.3 and later), or, for an older backup, those in its `archives/` folder that are missing here.
3. Start Canon.

From 0.19.3 a backup of an encrypted Canon carries its archived years inside, so one file — local or from Google Drive — restores everything. Older backups (and those of a Canon not encrypted yet) keep the archived years in the backup folder's `archives/`: keep that folder too.
