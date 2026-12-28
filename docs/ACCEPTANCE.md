# Acceptance on real machines

Before Canon is relied on unattended, or replaces a church's books outright, each check here is run on a real machine
and its result written in the table under it (0.22.0, from the v0.19.1 review). Automated tests and CI can't stand in
for these: they don't reboot a NAS, sign into a second Windows account, or run a church's month.

What CI already checks for every change, so it needn't be repeated by hand to know it works at all:
- the tests, the type check and the build on Linux, Windows and a Mac;
- the Docker image built and started on **amd64 and arm64** (0.22.0): healthy, a backup made inside it and encrypted,
  `docker stop` in normal use and during start-up exits cleanly, the backup restored by hand, and a melody with Chinese
  words drawn inside the container ([Docker check](../.github/workflows/docker-check.yml));
- a backup restored alone onto an empty computer with the recovery key, and through Google Drive and S3-type storage, both stand-ins (`tests/`).

**0.24.1 was released before these results were in** (the maintainer's decision, 2026-12-26). Until a table below has
its row, that check hasn't been done on a real machine.

How to record a result: one row per run, with the date, the Canon version (About Canon), the machine, **Pass** or
**Fail**, and anything unexpected. A failure goes to an issue; the row links it. Write only fictional data into an
issue or this file — never a church's members, money or backups.

## A. Docker on a NAS or a server

Set up as in [DOCKER.md](DOCKER.md). Use a **test copy** for A7 (below), never the church's live Canon.

| # | Do | Expect |
|---|---|---|
| A1 | `docker compose pull && docker compose up -d`; then `docker image inspect ghcr.io/moonlight-lupin/canon:latest -f '{{.Architecture}}'` and `uname -m` | The image matches the machine: `arm64` on `aarch64`, `amd64` on `x86_64`. Canon opens in a browser |
| A2 | `docker inspect -f '{{.State.Health.Status}}' canon`; About Canon | `healthy`; the version you pulled |
| A3 | Settings → Backups → **Back up now** | A `canon-….db.enc` file in `./backups` next to the compose file; with Google Drive connected, the same file in the Drive folder "Canon backups" within half an hour |
| A4 | Restart the NAS (or `sudo reboot`) | Canon answers again without anyone starting it (`restart: unless-stopped`); nothing is lost |
| A5 | `docker compose stop canon`; `docker inspect -f '{{.State.ExitCode}}' canon`; `docker compose start canon` | Exit code `0`; the log ends with `Canon has stopped`; it starts again |
| A6 | Update when a new version is out: `docker compose pull && docker compose up -d` | The new version in About Canon; a copy in `pre-upgrade/` in the data volume (`docker run --rm -v canon_canon-data:/data alpine ls /data/pre-upgrade`) |
| A7 | **Restore drill** on a test copy (a second compose project with `CANON_TEST_COPY=1`, see DOCKER.md): Settings → Backups → **Restore from a file…** with the newest backup of the live Canon | The test copy shows the live Canon's members, services and books as of that backup, archived years included; the banner says it is a test copy; no e-mail is sent |
| A8 | A service with a song that has a melody, in English and Chinese: Outputs → **Files** → PowerPoint and Word | The melody is drawn with its numbers and both languages' words; the words under the notes aren't repeated below on the slide |
| A9 | A new NAS, or a new volume: start Canon empty, then restore a backup by hand with the recovery key (DOCKER.md, "Restoring a backup") | Canon starts with that backup's data; a new recovery key is shown once |

| Date | Version | Machine (model, processor) | A1–A9 | Notes |
|---|---|---|---|---|
| | | | | |

## S3. One real storage bucket (0.23.0)

S1–S3 passed on 2026-12-26; **S4 is still needed once**. Use a bucket and a key made for this test, and remove both afterwards. A test Canon with made-up members will do; not one with `CANON_TEST_COPY=1`, which sends nothing.

| # | Do | Expect |
|---|---|---|
| S1 | Settings → Backups → **Backup storage (S3)** → **Connect a storage**, with a key that can't delete if the provider offers one | **Connected**; the same with a wrong secret key says that the storage doesn't accept it |
| S2 | **Back up now** | Within a minute **Last sent** names the backup, and the file is in the bucket |
| S3 | **Test a restore** | The number of members and services of that backup |
| S4 | On another, empty Canon: connect the same bucket, **Backups in the storage** → **Copy to this computer** → **Restore** | It asks for the recovery key, then holds the first Canon's data |

| Date | Version | Storage (provider, region) | S1–S4 | Notes |
|---|---|---|---|---|
| 2026-12-26 | 0.25.1 | Cloudflare R2 | S1–S3 **Pass**; S4 not done | Reported by the maintainer. An earlier try failed before sending anything (backups over 30 MB); fixed in 0.24.1 |

## S4. The skill in a real AI app (0.24.0)

With an AI app that supports the MCP Skills extension, signed in, and connected to a Canon with made-up data.

| # | What to do | What should happen |
|---|---|---|
| S4.1 | Ask which skills the Canon connection offers (in Claude Code: an ordinary window, not `claude -p`) | `canon-church-assistant` is named |
| S4.2 | Ask it to load the skill and quote its first heading | "Canon church assistant" |
| S4.3 | With Templates at Read & write, ask for a slide template with another background colour | It asks first, then gives a link that opens the new template in Canon; the church's own templates are as they were |

| Date | AI app and version | S4.1–S4.3 | Notes |
|---|---|---|---|
| 2026-12-25 | Claude Code 2.1.355, made-up data | S4.1 partly, S4.2 read but not loaded, S4.3 partly | S4.1: it named the skill from Canon's instructions, but the skill was not in its own list of skills. S4.2: told to read the skill over the connection, it read `skill://canon-church-assistant/SKILL.md` and quoted "Canon church assistant"; it could not load it as a skill. S4.3: it made the new template and gave the link, and every other template was unchanged, but it did not ask first. |
| 2026-12-26 | Claude Code 2.1.355 with Canon 0.25.0, made-up data | S4.1 and loading yes; S4.3 not repeated | S4.1: it named `canon-church-assistant` as the one skill of the connection. Then, asked only to suggest three hymns, it loaded the skill by itself before anything else, and looked at past services and the library as the skill says. Everything went over MCP 2026-07-28. |
| 2026-12-27 | The Claude app, over a public address, with Canon 0.25.1 | S4.1 and S4.2 **Pass** when asked; S4.3 not tried | Reported by the maintainer. The skill was listed and loaded, and its reference file `references/playbooks.md` opened. The app did not load it unprompted: its list of skills cut the description at about 130 characters, before any of the words that say when to use it. Changed in 0.25.2. |

**Why it didn't load on 2026-12-25:** Claude Code asks for skills only over MCP 2026-07-28, which Canon speaks from 0.25.0; and that trial, like the one with a small test server on the newer version, used `claude -p`, which never loads skills from a connection. Try it in an ordinary Claude Code window.

**Still to try:** the Claude app loading the skill **unprompted**, with 0.25.2 or later: in a new chat, "suggest three hymns for Sunday" loads the skill before any `canon_*` tool. The app may keep an older copy of the skill for an hour or more, so an early miss is not a failure.

## S5. Sheet music from an AI app (0.26.0)

From an AI app that can't open Canon's address itself (the Claude app, with no access to the site), connected to a Canon with the Library at Read & write and Sheet music shared. Use a test song and made-up files.

| # | What to do | What should happen |
|---|---|---|
| S5.1 | Give it a one-page PDF and ask it to add it to the test song | Added in one call; the page opens in Canon |
| S5.2 | The same with a file over 100 KB | Sent in parts, then saved once |
| S5.3 | Ask it to replace the second file with another | It asks first; the new file stands in the same place and the old one is gone |
| S5.4 | After each, ask for the song's files (`canon_sheet_music`) | `bytes` and `sha256` are those of the file on your computer (`Get-FileHash` on Windows, `shasum -a 256` on a Mac) |

| Date | AI app and version | S5.1–S5.4 | Notes |
|---|---|---|---|
| | | | |

## B. Windows, in the background

Set up as in [ADMINISTRATION.md](ADMINISTRATION.md#in-the-background-on-windows), on the office's own account.

| # | Do | Expect |
|---|---|---|
| B1 | As administrator: `powershell -ExecutionPolicy Bypass -File scripts\windows-task.ps1 install -User <PC>\<office account>`; then `… status` | The task **Canon** runs as the office account; Canon answers; `status` shows the task, Canon and the icon |
| B2 | Restart the PC and don't sign in; open Canon from another computer on the network | Canon answers before anyone signs in |
| B3 | Sign in as the office account: the icon by the clock | Green dot; click opens Canon; right-click **Exit** stops it (grey dot); **Canon** in the Start menu starts it again |
| B4 | Sign in as another account on the same PC | The icon shows whether Canon is running, but can't stop it |
| B5 | Stop the Canon process by hand (Task Manager → end `node.exe`) | Within a minute the task starts it again |
| B6 | **Lost Windows profile**: copy the whole Canon folder (with `data\keys.json`) to another Windows account or a spare PC and start it there | Canon starts **locked** and asks, on that computer only, for the recovery key; with it, Canon opens and keeps working on the next start without asking again |
| B7 | About Canon → **Updates** → install the newer version | Canon restarts by itself on the new version, still as the task |

| Date | Version | Windows version, PC | B1–B7 | Notes |
|---|---|---|---|---|
| | | | | |

## C. A pilot month with a church

With the church's operational owner (the person who will look after Canon), over one month of real use.

| # | Do | Expect |
|---|---|---|
| C1 | Each Sunday: plan the service, mark it **Final**, staff the rota, print the bulletin, run the slides | Done in Canon alone, by the people who usually do it |
| C2 | Each Sunday after: the service record (attendance, offerings) | Recorded the same week |
| C3 | Month end: import the bank statement, reconcile, run the month's report (see the guide, Book-keeping) | The books agree with the bank to the cent |
| C4 | An expense claim: submitted, approved, paid (see the guide, Expense claims) | Each step by its own person; the payment matches the claim |
| C5 | The restore drill (A7, or B6 on Windows) | The church's owner does it from these instructions, without help |
| C6 | What was learned | Written below: what was slow or confusing, what was missing, what was changed afterwards |

| Month | Church (no names needed) | C1–C5 | What was learned |
|---|---|---|---|
| | | | |
