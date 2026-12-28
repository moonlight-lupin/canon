# Changelog

What changed in each version of Canon. How to update and how to go back: [docs/UPGRADING.md](docs/UPGRADING.md). What's planned next: [docs/ROADMAP.md](docs/ROADMAP.md).

"Database" lines say when a version upgrades the database. Canon does this by itself on start and keeps a copy of the database from before (from 0.11.0).

## 0.26.0 — AI assistants add and replace sheet music in the conversation

- **An AI assistant can add a scan to a song with the file in the tool call** (`canon_add_sheet_music`), without opening Canon's address: hosted AI apps often can't. A file too long for one call goes in parts; nothing is saved until every part is in and the file's SHA-256 matches. Upload links stay, for phones, scripts and large batches.
- **It can replace a wrong scan** (`canon_replace_sheet_music`), after you agree: the new file takes the old one's place, and the old file is deleted. If the scan has changed since the assistant looked at it, nothing is replaced.
- Both need the Library at **Read & write** (Settings → AI / MCP), like upload links. A file the song already has isn't added twice.
- **The change log says who added, replaced or removed sheet music,** in Canon or through an AI assistant; it used to say nothing. Pages added through an upload link aren't in it: nobody is signed in there.

## 0.25.6 — Melodies: the writer and composer beside the key

- **Who wrote the words and the music stands at the upper right of a printed melody,** level with the key and time signature, as in Chinese hymnals. They come from the song's **Author** and **Composer**, so there is nothing to type again. In the bulletin and the Word download; slides don't show them.
- **The tune's name and the copyright notice stay below the song.** So do the names when they are too long to fit beside the key, when the melody has no key or time signature above its notes or has a heading of its own, and for songs without a melody.
- **The labels follow the bulletin's first language:** 词, 曲 and 曲调 in a Chinese bulletin; Words, Music and Tune were always in English before. This goes for every song's credits, with or without a melody.

## 0.25.5 — Melodies: the key above the notes, the words printed once

- **A melody's key and time signature stand on a line of their own above the notes,** instead of taking room in the first line. Every line of notes now starts at the same place. A tempo written with them stands there too.
- **Every melody gets this by itself,** in the song editor, on the slides, in the bulletin and in the Word and PowerPoint downloads. Saved melodies are not changed. A change of key or time further on stays where it happens, and a melody with a header of its own (`@head`, `H.title:`) is drawn as before.
- **The notes are no smaller.** The pictures on the slides and in the bulletin leave out the empty margin that was above and below the melody. A long stanza is still shared evenly over its slides; the first one has the key and time signature.
- **The bulletin prints a song's words once.** Words under the melody's notes are no longer printed again below it, as on the slides since 0.21.6; this saves paper too. A language or stanza that isn't under the notes still prints below, and so do the credits and copyright notice. The Word download does the same. To have the words below as well, tick **Print the words below a melody as well** in the bulletin template.
- **First verse only** in a bulletin template prints the refrain's words under the melody too, when the refrain follows the first verse.
- **Fixed: a slide showed pieces of the next slide's music.** When a stanza's melody was spread over several slides and had the whole slide to itself, the lines before and after could show, cut off, at the top or bottom. The PowerPoint download was right.

## 0.25.4 — Clear answers about encryption

- **An AI assistant can now say whether Canon is encrypted.** With Administration shared, it was never told about the database, and for an encrypted Canon one answer said that the backups were not encrypted while another said they were. Now each answer gives the same three facts: the **database**, the **backups**, and the **disk**.
- **The disk is another matter than the database.** Canon can't see whether the whole drive is encrypted (BitLocker, FileVault, an encrypted volume on a NAS); it only knows whether an administrator pressed **Done**. The checklist and the assistant now say so.
- **Security checklist:** a new first line, **Database encryption**, also says where the keys are. In Docker they lie beside the database, so an encrypted disk still matters there.

## 0.25.3 — Borders on printed labels

- **Labels print with a border to cut along,** in the lending library and the asset register, for those who print on plain paper. The border was on the screen but not on the paper. Untick **Borders for cutting** on the print page for sticker sheets that are cut already; Canon remembers it on that computer. A label printer prints none: each label comes out by itself.

## 0.25.2 — AI apps find Canon's skill first

- **Canon's skill is easier for an AI app to find.** An app may show only the start of a skill's description, so it now begins with what people ask for: services, hymns, rota, bulletins 崇拜, members, lending, accounts, claims and reports. The rest names the parts that were missing: equipment, melodies, templates, the monthly report and administration.
- **Loading the skill is the first thing Canon tells an AI app,** or calling `canon_whoami` when the app can't take skills. Before, the skill was mentioned only at the end.
- **Less to read for small questions:** the skill asks for the long agent handbook only before larger tasks. Of the ready-made playbooks, only those that build whole services do (planning a service, a catechism series, bringing in an old bulletin); suggesting hymns, for one, no longer does.
- **`canon_whoami` says which Canon is running** (`canon.version`), in its short answer too: ask your AI app "which version of Canon is this?". It only reports the version; it doesn't look for updates.

## 0.25.1 — Slurs in melodies: jpFun 2.0.0

- **Slurs and ties are easy to write:** put the notes in parentheses, `(1 2)`. It works over a bar line and a new line too. The labelled form (`@tie`) still works.
- **Melodies already saved look and sound the same.** Before, brackets moved notes by an octave; jpFun 2.0.0 gave parentheses their new meaning. The first time this version starts, Canon rewrites the melodies that used brackets, putting a comma or an apostrophe on each note. The melody as it was stays in the Change log. Backups and library files from an older Canon are rewritten the same way.
- **A melody Canon can't rewrite safely** (brackets inside a function) is kept as typed and named in Canon's window or log.
- **Clear messages** for a parenthesis left open, one note alone in parentheses, and a `/` written outside them.
- Also rewritten: an open ending (`@volta(…, open=true)`) and `@adjust`'s `dw` and `dh`, which jpFun now writes another way.
- jpFun 2.0.0 (Apache-2.0) is pinned to that exact version; 1.4.0 before. The database's version doesn't change. Going back: [docs/UPGRADING.md](docs/UPGRADING.md).

## 0.25.0 — AI apps get Canon's skill by themselves, over the newer MCP version (first released in 0.25.1)

- **The newer MCP version (2026-07-28)**, beside the ones Canon already spoke, at the same address. Newer AI apps use it by themselves; older ones go on as before. Connections made earlier keep working: nobody has to connect again.
- **Claude Code loads Canon's skill from Canon itself**, always the one for this version. It asks for skills only over the newer version, so until now the skill had to be installed by hand.
- The tools, what each account may do, and the activity log are the same on both versions. An app is told never to keep one person's list of tools for another.
- Underneath, Canon moved to the new MCP library; the old one gets fixes only until about the end of January 2027.

## 0.24.2 — Labels for many books at once, and clearer names for two pages

- **QR labels for many books at once:** **Print labels** on the lending library's Catalogue tab prints every copy of the books listed there. Before, labels were printed one book at a time. In the library and the asset register, tick rows to print only those.
- **Labels not printed yet:** a new filter in both lists. After printing, **Mark as printed** takes those labels off it.
- **More than 500 labels:** the asset register left out the rest without saying so; now every label is printed.
- **Co-workers is now "Leaders & staff"** (核心同工): pastors, elders, deacons, staff and lay leaders. **Volunteers is now "Serving teams"** (聚会事奉人员): the people on the rota. A position's employment "Volunteer" is now "Unpaid". Only the words change: page addresses, imports, roles and AI tools stay as they were.
- Database: library copies and assets each get one new column, for when the label was printed.

## 0.24.1 — Large backups reach the storage, and the recovery key prints with its QR code

The first release since 0.21.9: it brings everything under 0.22.0 to 0.24.0 below as well. Coming from 0.21.9, read [docs/UPGRADING.md](docs/UPGRADING.md) first.

- **Backups over 30 MB to S3-type storage:** sending one, or fetching it back, failed with an error about a "delay" before anything was sent.
- **The recovery key's printed sheet has its QR code every time:** it could print as an empty box, mostly the first time the sheet was opened. If yours did, the key printed in letters works the same: there is no need for a new one.

## 0.24.0 — AI assistants make templates, and get Canon's skill by themselves (first released in 0.24.1)

- **Slide and bulletin templates through the connection:** with Templates at Read & write (Settings → AI / MCP), an assistant can make a slide or bulletin template: colours, fonts, text size, lines per slide, paper, cover, what is printed and the page layout (`canon_save_template`). It gives a link to look at the result before a service uses it.
- **Never the church's own:** an assistant changes only templates it made. Canon's own, the ones people made, the church default and any that a coming service or a service template uses are refused.
- `canon_get_templates` now gives a slide or bulletin template's settings and what each one takes.
- **Canon's skill over the connection:** AI apps that support the MCP Skills extension take the skill from Canon itself, always the one for this version. The installable folder, the prompts and the handbook stay for the others.

## 0.23.1 — AI assistants can read sheet music in PDFs (first released in 0.24.1)

- **PDFs come as pictures:** where sheet music is shared with AI assistants (Settings → AI / MCP → Library → Sheet music), `canon_sheet_music` sends each page of a PDF as a picture. Before, only scans and photos were sent.
- **More than six pages:** an answer still holds six pictures, and now says how to get the next ones. A damaged or locked PDF is named and doesn't keep the others back.
- A PDF is drawn apart from the rest of Canon and stopped if it takes too long. New library: `@hyzyla/pdfium` 3.0.1 (MIT), Chrome's PDF reader.

## 0.23.0 — Off-site backups to S3-type storage (first released in 0.24.1)

- **Backups can also go to a storage bucket:** Amazon S3, Cloudflare R2, Backblaze B2, DigitalOcean Spaces, or the church's own S3 server. Set it up in Settings → Backups, beside Google Drive or instead of it. Only the backups of an encrypted Canon are sent.
- **Canon only adds copies there, never deletes.** Its key doesn't need that right, so someone who takes over Canon's computer can't delete them; the storage's own rule removes old ones.
- **Test a restore** fetches the newest copy, opens it and reads it through, without touching the church's data.
- Failures show in the same banner and e-mail as other failing backups. The banner now names every place that fails, not only the first.
- **Fixed:** a backup brought in from Google Drive or from a file was sent to Google Drive again, as if it were the newest one.
- The security checklist counts copies that reach Google Drive or the storage as kept away from this computer.

## 0.22.1 — Several roles for one account (first released in 0.24.1)

- **An account can have several roles**, e.g. Treasurer and Librarian: it may do whatever any of them allows, and so may its AI assistant. External guest stays on its own. Existing accounts keep their role.
- Combinations that let one person do what is safer done by two are pointed out, not refused.
- **User accounts shows who approves expense claims**, with their limits, and how many approvers have no account.
- **Removing an approver's account** asks whether they stop approving too. Before, they went on approving on their phone without a word.

## 0.22.0 — Backups that say when they fail, safer restores and upgrades, and stricter doors (first released in 0.24.1)

From a review of the whole of Canon.

**For everyone who runs Canon**
- **Backups:** a failing automatic backup, or one that doesn't reach Google Drive, shows a banner to administrators and e-mails them after the second failure in a row. Each backup of an encrypted Canon is read back before it counts. Large backups no longer hold Canon up or fill its memory.
- **Restore:** the backup is checked and upgraded before it takes the current data's place, so one that can't be used changes nothing. A restore signs everyone else out and ends AI assistants' connections.
- **Upgrades** that are interrupted go on from the last finished step, and the copy from before the first try is kept.
- **An update from inside Canon** that is cut off (a power cut) while its files are written goes back to the version before.
- **Archiving** makes a backup first, and checks the archive before anything leaves the database.
- **Encrypt now** encrypts the older plain copies in the background.
- **A tunnel or proxy on another computer** has to be entered in Settings → Church → Public address. So has one on the same computer, if Canon runs in Docker and the proxy doesn't. One in the same Docker network, or on the same computer without Docker, works as before.
- **One Canon per data folder:** a second one refuses to start.
- **`npm run reset-admin`** gives a locked-out administrator a new password, on Canon's own computer.
- Docker: a memory limit, no new privileges, and `CANON_HTTP_BIND` to keep port 3000 off the office network.

**Fixes**
- Access by role and by congregation is applied the same way however an address is written.
- A congregation can't be deleted while accounts are limited to it, or once posted journals carry it.
- **Amounts in imports:** `50.375` was read as 50,375.00. An amount that could mean two things is now reported, not guessed at, and a bank line whose amount can't be read is listed with its row. All dates in a journal file are read the same way.
- Foreign cash shared over several offerings adds up to the cent.
- **Expense claims** are part of a member's personal data export, and of erasing it: claims they submitted stay for the auditors with a masked name (`AXXX TXX`), also in the change log. The history of another member with the same name is no longer changed.
- Sign-in limits count tries as they arrive, and by the visitor's real address; the answer to "send me a code" takes as long for an unknown address as for a known one.
- A page left open over an update reloads itself instead of failing.
- Pictures and receipts are no longer kept by the browser after access to them ends.
- Newer versions of the packages Canon uses; the release workflow publishes only a version whose tests pass.
- **AI assistants** can't change a member's e-mail address, where sign-in codes go, or add a second member with the same one. A claim they draft for another member is shown to that member only after the office has checked it. What people outside the office typed is marked as such in the answers they get.
- **Database:** expense claims get one new column.

## 0.21.9 — Fixes from a review of 0.21.8: melodies on two pages, Chinese words on a Linux server, bulk upload links

From a review of 0.21.8 with fictional hymns.

- **A melody on two or more pages lost every page after the first** in its pictures: on the slides, in the bulletin and in the Word and PowerPoint downloads (the song editor showed it whole). The pictures now draw the whole melody as one page: a `@page()` among the notes becomes a new line there. The melody as saved is not changed. A picture that would still come out on more than one page is not used, and the slide keeps its words as text.
- **Chinese words on a Linux server without a Chinese font** (0.21.8 drew the numbers and English there): the PowerPoint download drew the Chinese words as boxes and, because the melody was there, took them off the slide. Now the server leaves out of the picture the words it can't draw, and the slide keeps them as text; the English under the notes is still shown once. Windows, Mac and the Docker image have Chinese fonts and are unchanged.
- **Upload links for many songs skipped songs** when `missing_only` was used and some were uploaded between two calls: the next call's `offset` counted from a list that had shrunk, so with 201 songs the last one never got a link. `offset` is now a place in the whole list (in number order), and the answer gives `next_offset` to pass back. Without `missing_only` nothing changes.
- Tests: a two-page melody keeps every line and word, shared over two slides in order; a server without a Chinese font keeps the Chinese words on the slide and out of the picture, and with one shows both languages once; 201 missing songs give 200 links and then the last, with or without uploads in between, and a mixed list of missing, uploaded and unknown numbers.
- No database change.

## 0.21.8 — Melodies in the downloads draw on any Linux computer

- **Canon running directly on Linux** (not in Docker) drew the melodies in the Word bulletin and PowerPoint download as bar lines only when the computer had no Noto CJK font: Canon told the drawing library to use that font, and where it was missing the library found no font for the numbers either. Canon now looks at the font files the computer has and draws with the best of them — a Chinese font first (Noto CJK, Source Han Sans, WenQuanYi, Droid Sans Fallback), else DejaVu, Liberation, Noto Sans or FreeSans, with a monospace font for the numbers. Without a Chinese font the numbers and English words still draw; Canon's log says which fonts are missing and how to install them.
- Windows, Mac and the Docker image are unchanged: they had the fonts already.
- Found by CI: GitHub's Linux machines moved to Ubuntu 26.04, which has DejaVu, Lato, Liberation and Noto but no Noto CJK. CI now installs the Docker image's fonts on Linux, as 0.21.7's release did.
- The guide's troubleshooting says what to install.
- Tests: the font chosen for the Docker image, for Ubuntu without a Chinese font, for other Chinese fonts, for a computer with one font, and with none; on Linux, the chosen fonts draw the numbers.
- No database change.

## 0.21.7 — An AI assistant with a script can upload sheet music: links for many songs at once, and an exact check afterwards

From an assistant that added a whole hymnal's sheet music (460 PDFs in one run) and reported what stood in its way.

- **Uploading from a script is an official way.** The tool said an assistant "cannot upload files". That was only ever true of a tool call, which can't carry a file: an upload link has always taken a file from anything that can send one, and Canon can't tell a script from a phone. The tool, the playbook and the guide now say so. `canon_sheet_music_upload_link` answers with `post_to` beside `url`, and with `upload`: one file per request, the file's bytes as the body, `?name=` for its name, PNG / JPEG / WebP / PDF up to 10 MB, 30 pages a link. Nothing new is opened: a link still needs the Library at Read & write to make, and still only adds pages to its own song.
- **Links for many songs in one call**: `{"numbers": ["HP 1", "HP 2"]}` or `{"hymnal": "HP"}` (every song in it, in number order), with `missing_only` to leave out songs that already have sheet music. Each link comes with its number, song and the pages the song has now; numbers no song has are listed. Up to 200 links a call, then `offset` as the answer says. No new tool: the same one takes more.
- **An exact check**: `canon_sheet_music` gives each page's `bytes` and `sha256` (it gave only a rounded size), so an upload can be compared with the file it came from.
- **Expired upload links** are now also removed by the daily tidy. Until now they went only when the next link was made, so a big run's links stayed until someone made another.
- Not built, on purpose: a tool that has Canon fetch a file from a web address (it would let a connection make Canon call addresses inside the church's network), and file contents inside a tool call (an assistant can't write out a PDF reliably).
- Tests: a hymnal's links in number order, songs left out, numbers not found, more than 200, a file posted as the answer says and read back with the same SHA-256, a wrong file refused, and expired links gone after the tidy.
- No database change.

## 0.21.6 — jpFun 1.4.0: a held beat takes a word, and saved melodies are rewritten to look the same; slides show a melody's words once, larger; swap a service's main language

- **jpFun 1.4.0** (pinned to that exact version; 0.8.0 before). jpFun changed three things that would have moved a church's melodies. Canon follows jpFun, and **rewrites the melodies typed before** so each is drawn as it was:
  - **A held beat (`-`) now takes a word**, like a note or a rest. It took none, so every word after one would have sat one place early. Each held beat with words after it gets `{}` in every line of words: `L: A- men` under `3 - 2 -` becomes `L: A- {} men`.
  - **`@br(2)` no longer means "two lines down"**: the number is now the space above the next line. It becomes `@br() @br()`. `@pagebreak()` and `@pb()` are gone from jpFun: they become `@page()`.
  - **`*`, `_` and `^` in the words** now make them italic or bold, underlined or raised. Where they were typed to be printed, they get a backslash (`\*`), which prints them.
- **When it happens.** On the first start after updating, before Canon answers anyone; after restoring a backup made before; and when a library file from an older Canon brings melodies in. Each word is checked to be under the same note as before. A melody that can't be drawn at all (it couldn't before either) is kept as written and named in Canon's log. An administrator sees each rewritten melody in the **Change log**, changed by "Canon", with the text as it was.
- **Type new melodies the new way.** Write `{}` for each held beat that has words after it (held beats at the very end need nothing), and leave `@br()` empty. Canon says so under the drawing, and to AI assistants, when a word sits under a held beat or a small number is written in `@br()`. The example in the song editor, the guide, the notation reference and the AI playbooks show the new way.
- **The same size as before.** jpFun 1.x draws smaller (18 points where 0.8.0 drew 22). Canon asks for 22, so line breaks, slides and bulletins made to fit a melody still fit. A melody that sets its own size (`@set(fontsize=…)`) keeps it.
- **More is said when jpFun stops.** jpFun stops at an error it can't get past; the problems it met before that one are now listed too. Canon has its own words for a few more of jpFun's messages (a value it can't read, a value of the wrong kind, a name nobody defined, a value with a name the function doesn't have, a size it can't read, a bare `@br` at the start). Three messages jpFun no longer gives are gone.
- **Which word is under which note** is now read from where each word was typed, so a short first line of words no longer confuses the count for the lines after it.
- **Slides don't repeat the words under a melody.** A melody's words are already under its notes, so the slide no longer shows the same words again below. When the melody carries the stanza's words in every language on the slide, it has the whole slide and is drawn about three times larger than the band it had; when it carries only some languages, the others stay below it. Lines of words named after their stanza (`L(1):`) count; a plain `L:` counts only in a one-stanza song. The PowerPoint download does the same. A melody that can't be drawn leaves the slide's words as before.
- **Main language, and Swap.** In a service's details, **Main language** chooses which of its languages comes first on the slides, the bulletin and the other outputs, and with two languages **⇄ Swap** changes them round (English / Chinese to Chinese / English). The order used to follow the church's list and could not be changed for one service.
- **Three languages at most** was already the rule for a service; the details now say so, and a fourth language's box is greyed out instead of doing nothing when ticked.
- The four melodies in Canon's library are the same tunes, written the new way.
- **Not converted, because rare:** a line of words written whole inside quotation marks (`L: "…"`), and `gap` as a value of `@page(…)`. jpFun reads both differently now; look at such a melody after updating.
- Tests: the converter on English, Chinese, ties, rests, two parts and line breaks; the one-time rewrite, its log entry and a melody saved meanwhile; older and newer library files; a word under a held beat; `@br(2)`. If a later jpFun moves the words again, a test fails.
- **Database: version 45** (`song_melodies.notation`). Each melody records which notation it was written for; the ones there before are rewritten as above. Canon keeps a copy of the database from before, as always.

## 0.21.5 — Fewer AI tools: 59 become 47, with nothing lost; AI assistants can read the guides from tools

- **AI assistants get 12 fewer tools and can do all the same things.** Tools were only merged when they share the same part of Canon, the same read or write access and the same conditions, so **Settings → AI / MCP** still means the same: each module's Off / Read only / Read & write gives the same abilities, and the screen's list and counts follow the tools by themselves. Accounts, personal data, audit records and all-or-nothing batches work as before.
- **This renames tools.** An agent or script that names an old tool must change; a connected AI client picks up the new list when it reconnects. Old → new:
  - `canon_admin_overview`, `_accounts`, `_change_log`, `_record_views`, `_settings` → `canon_admin` with `view` (`overview` is the default). `canon_admin_backup_now` and `canon_admin_run_checks` stay: they are actions.
  - `canon_books_report`, `canon_books_journals`, `canon_bank_statements` → `canon_books` with `view`: `report`, `journals`, `statements` (`overview`, the default, is the old `canon_books`).
  - `canon_draft_reversal` {journal} → `canon_draft_journal` {reverses}.
  - `canon_update_team_members` → `canon_update_rota` operations `team_add`, `team_set_leader`, `team_remove`, each with `team_id`; the roster comes back in `teams`.
  - `canon_set_unavailability` → `canon_update_rota` operations `unavailable_add`, `unavailable_remove`. Rota, roster and away-date changes can now share one all-or-nothing batch.
  - `canon_update_group_members` {group_id, ops} → `canon_save_group` {id, members}. A new group and its members can now be saved together, all or nothing. `canon_save_group` is marked as able to remove things, because it can remove members.
  - `canon_song_report`, `canon_scripture_report` → `canon_worship_report` with `report`: `songs`, `scripture`.
- **An option meant for another view is refused**, instead of being ignored and returning the wrong thing.
- The tool list is about 4% smaller for an AI assistant (the merged tools still describe every option). The Change log and AI activity keep the old names on entries from before.
- **The guides reach every AI assistant.** The notation guide for melodies and the agent handbook were only MCP resources, and not every AI client can read those: an assistant could see where the guide was but not open it. `canon_melody {"guide": true}` now returns the notation guide and `canon_whoami {"guide": "agents"}` the handbook, with no new tools. The resources stay. The staff user guide stays a resource only: it is too long for a tool result.
- **The usual catches are in `canon_melody`'s own description**, where every assistant sees them: a melody over several lines goes inside `N: { … }`, a new line is `@br()` with its parentheses, and a rest takes a word (write `{}`).
- The `write_melody` playbook no longer says a melody is only for the musicians: since 0.21.3 it also goes on the slides and in the bulletin. The playbooks, the handbook, the skill and the server's instructions name the new way to read the guides.
- Tests: every merged tool over the connection; the Settings list and what an agent is offered agree at each level; a batch mixing team and away-date changes rolls back whole; options for another view are refused; each guide comes back whole from its tool, and the catches stay in the description.
- No database change.

## 0.21.4 — jpFun 0.8.0: Canon's words for melody problems take jpFun's own details

- **jpFun 0.8.0** (pinned to that exact version). It now gives the details of each problem (the function, the value written, the key used instead, a bar's beats and time signature) as separate values, as Canon asked for upstream ([madderscientist/jpFun#4](https://github.com/madderscientist/jpFun/issues/4)). Canon's English and Chinese sentences under the drawing, and from `canon_melody`, take them from there instead of picking them out of jpFun's Chinese message, so a reworded message can no longer leave a detail blank.
- **A key Canon can't read** (`@1(H4)`) is now one problem, saying which key is used instead (C4), the same as a key written unusually (`@1(g4)` → G4). Five of jpFun's problems that Canon had words for no longer exist in jpFun (an unclosed quotation mark, for example, is now reported as the unclosed `@…(`); their sentences are gone.
- The four melodies in Canon's library, and every example in the guide and the notation reference, draw exactly as they did with jpFun 0.7.0.
- jpFun 0.8.0 draws a few music symbols (turn, coda) from the Bravura font (SIL Open Font License 1.1); its licence ships with jpFun, and the README says so.
- Tests: each sentence is filled from jpFun's details, with nothing left blank; every jpFun problem Canon has words for still exists in the pinned jpFun.
- No database change.

## 0.21.3 — Melodies on the slides and in the bulletin; Sheet music is the scans again

- **Outputs → Sheet music shows only the uploaded scans and PDFs again.** It is the pianist's page, and a melody in numbered notation has no chords or harmony to play from. A song with a melody but no scans counts as "without sheet music" again.
- **The slides show each stanza's melody above its words**, in a band across the top of the slide, in the slide's colours and languages. A long stanza spread over several slides shares out its lines of music between them. Slide templates have **Show melodies above the words** (on by default).
- **The bulletin prints a song's melody under its title** (or under its title in a separate words section), for the stanzas being sung, in the bulletin's languages. Bulletin templates have **Melodies under song titles (numbered notation)** (on by default). The page layout measures the melodies, so pages still break in the right places.
- **The PowerPoint and Word downloads have them too.** The server draws each melody (in a thread of its own, with the same limits as the check) and turns it into a picture: a PNG on the slide; in Word a sharp drawing with a PNG for older versions. The Docker image now installs fonts (Noto CJK and DejaVu, about 60 MB) for the notes and the Chinese words.
- **Name each line of words after its stanza**: `L(1):`, `L(2):`, `L(R):` for a refrain. A slide shows only its stanza's lines; the bulletin numbers them. A plain `L:` goes with every stanza, as in the four melodies Canon's library brings. A line with Chinese characters is the Chinese one. The guide, the notation reference (`canon://guide/jianpu`, the skill's `references/jianpu.md`), the `write_melody` playbook and `canon_save_melody` say so.
- Melodies are still not on the share pages or the attendees' bulletin link, and not part of a song's fields for AI tools.
- **The full-screen slide (Outputs → Slides, as projected) fills the screen.** It had been only as tall as its words, so the words sat near the top instead of in the middle and the footer was not at the bottom; the presenter view, the template previews and the PowerPoint download were right.
- `@resvg/resvg-js` 2.6.2 (MPL-2.0) is pinned to that exact version, for the pictures in the downloads.
- Tests: each stanza's lines of words, by language; a stanza over several slides shares out its lines of music; the template switches, on for templates from before; the PowerPoint and Word files carry the picture only where there is a melody, none with the switch off, and a melody that can't be drawn is skipped; Sheet music and a service's render carry no melody; the melodies need a sign-in.
- No database change.

## 0.21.2 — Melodies for the Doxology, Gloria Patri, Threefold Amen and The Lord Is in His Holy Temple

- **Canon's library brings four melodies in numbered notation**: the Doxology (OLD HUNDREDTH, in G), Gloria Patri (GREATOREX, in E♭), the Threefold Amen (Danish, in F) and The Lord Is in His Holy Temple (Root's QUAM DILECTA, in D♭), with their words in English and, for the Doxology and the Amen, Chinese. Each was read note by note from a public-domain source (the Cyber Hymnal / CCEL and Hymnary.org) and passes Canon's own check.
- **Two responses join the library**: the Threefold Amen and The Lord Is in His Holy Temple (Habakkuk 2:20; the Chinese words from the Chinese Union Version).
- A church that already has one of these songs gets its melody once, on its next start (or with **Canon's library**), only if the song has no melody: a melody it typed is never touched, and one it cleared stays cleared unless it asks for the library back (**Also add back the ones you deleted**). **Canon's library** counts the melodies it added.
- Tests: the four melodies draw without problems; a new library gets them; a church's own or cleared melody is respected; a church from before gets them once.
- No database change.

## 0.21.1 — Melodies: a rest takes a word

- **The notation guide was wrong about rests.** It said a rest takes no word. In jpFun 0.7.0 a rest (`0`) takes one, like a note, so every word after a rest was printed one note early unless the writer put `{}` where the rest is. So does the second note of a tie, which the guide also said took none. The guide (Library → **Melodies in numbered notation**), the notation reference for AI assistants (`canon://guide/jianpu`, `references/jianpu.md` in the skill, with an example) and the `write_melody` playbook now say to write `{}` for each rest.
- **A word under a rest is pointed out** under the drawing and by `canon_melody` (a warning, `C_WORDS_UNDER_REST`, with the first such word and how many), for each line of words. A melody with several parts is left alone, as for words left over.
- Tests: where jpFun puts words (a rest and a tied note take one, a held beat and a whole-bar rest don't), so a jpFun upgrade that changes it shows up; the new warning, also with punctuation beside the words; the notation reference's examples pass Canon's own check as well as jpFun's.
- No database change.

## 0.21.0 — Melodies in numbered notation (jianpu); the public address in Settings → Church

- **A song's melody in numbered notation.** In the Library, a song's editor has **Melody in numbered notation** under its sheet music: type the tune as text in the notation of [jpFun](https://github.com/madderscientist/jpFun), with a line of words under it for each stanza or language, and the jianpu is drawn beside it as you type. Whatever can't be drawn is listed with its line and column, the usual mistakes in Canon's own words (English or Chinese; jpFun writes its messages in Chinese only). **Start from an example** fills in the Doxology; **Save** keeps the melody with the song. A song with a melody shows **♫ Melody** in the list. The guide's **Melodies in numbered notation** explains the notation.
- **Outputs → Sheet music** draws each song's melody before its scanned pages, to print or to open on a tablet; a song with a melody no longer counts as "without sheet music".
- Like sheet music, melodies stay inside Canon: not on the share pages or the slides, and not part of a song's fields for AI tools.
- **AI assistants can write melodies, when an administrator allows it.** Settings → AI / MCP → Library → **Melodies**: **Off** (the default), **Public-domain songs**, or **All songs (our licence)** for a church whose licence lets it copy or arrange the music. Then `canon_melody` reads a song's melody or checks jianpu text (problems by line and column, in plain English), and `canon_save_melody` saves one: refused with errors, and a melody someone typed is replaced only with `replace: true`. The playbook `write_melody` writes a hymn's melody from its sheet music; the notation is in the resource `canon://guide/jianpu` (`docs/JIANPU-NOTATION.md`, and `references/jianpu.md` in the skill). `canon_whoami` says which songs' melodies are shared. Library files carry them with the sheet music, and importing one adds a melody only to a song that has none. They are not in the CSV import or export.
- jpFun 0.7.0 (Apache-2.0) is pinned to that exact version. In the browser it loads only on the pages that draw a melody; the server uses it only to check melodies for AI assistants (it draws nothing there).
- Tests: saving, clearing and the size limit; a viewer can't change a melody; it goes with its song; it is listed with a service's sheet music; AI tools never see it; library files carry it; the guide's examples are drawn by the pinned jpFun.
- **Melodies that can't go wrong quietly** (an adversarial test of the editor): Chinese-keyboard punctuation in the notes (，’－—｜, full-width digits) is read as notation instead of silently giving wrong notes, and Canon says so; a melody with no `@br()` gets a new line every 4 bars instead of one crushed line; words left over after the last note are pointed out; far more than a hymn needs (`@br(1000000)`, thousands of bars) is refused before drawing or saving, and drawing runs in the background with a time limit — such a melody had frozen the editor and the Sheet music page, and could run the server out of memory through `canon_melody` (the server now checks melodies in a thread of its own, with memory and time limits).
- A new song whose hymnal numbers or melody couldn't be saved no longer becomes two songs when you press **Save** again.
- On a phone, the editor's drawing keeps readable digits (it scrolls sideways) instead of shrinking to about 8 px; near the 50,000-character limit a count appears under it and **Save** waits until the melody is short enough.
- **The public address moved to Settings → Church.** It was under Settings → AI / MCP, but it is the address for everything people open from the internet: the visitor form, the bulletin and share links, links in e-mails, members' claims and the lending library on their phones, as well as AI assistants. It works as before (**Check**, then **Save**); AI / MCP now shows it with a link to change it, and every message and checklist item that pointed at AI / MCP for it points at Settings → Church.
- Database: version 44 (`song_melodies`).

## 0.20.4 — Release notes formatted, packages updated, old translations tidied

- **About Canon → Updates shows the release notes formatted**: lists, bold, `code`, headings and links, with the guide's own safe renderer (no HTML from the notes is ever run), instead of the raw Markdown text. Links to files in Canon's repository (e.g. docs/UPGRADING.md) open on GitHub at that release's version. Long notes scroll inside the card. A test covers the links; checked in the browser.
- **Packages updated** within their versions: express 5.3.0, nodemailer 10.1.0, vite 8.3.4, zod 4.6.7, docx 9.10.0, the MCP SDK 1.32.1 and three development tools. Every test passes, the app builds, and its pages load with no errors.
- **Old translations tidied**: 31 Chinese phrases (Simplified and Traditional) that no screen uses any more (earlier wordings) are taken out. Each was checked against the code first.
- A two-step sign-in test could fail when a 30-second code ended in the middle of it (it worked out "the code that turned it on" again, a moment later), and then failed the two tests after it. The code is now worked out once. Canon itself didn't change.
- No database change.

## 0.20.3 — E-mail through AgentMail, with an API key

- **AgentMail as an e-mail provider.** Settings → E-mail has **AgentMail** beside Gmail, Microsoft 365 and Other provider. It needs no SMTP server: enter an **API key** and the **Inbox address** (an AgentMail inbox, e.g. church@agentmail.to), **Save**, then **Send test**. Canon sends through AgentMail's HTTPS API (`POST /v0/inboxes/{inbox}/messages/send`). E-mails go out under the inbox's display name, which is set in AgentMail, and the **Reply-to address** still applies. Everything that sends e-mail uses it: volunteer reminders, the lending library's reminders and codes, expense-claim notices and account-security notices.
- The API key is kept like the SMTP password: write-only, stored in Canon's database, never shown again or sent to the browser, kept out of the change log, with **Change** and **Clear**. A successful test e-mail is remembered for the inbox and key (the self-service checks of the lending library and claims), so a new key needs a new test. Churches on SMTP keep their earlier test.
- AgentMail's answers become clear messages: a key it refuses (401 or 403), an inbox it doesn't know (404), a refused recipient, too many e-mails at once (429), the service down, or no internet. A refused key or no connection stops a batch of reminders after the first, as with SMTP.
- Messages that asked for "the SMTP server" when no e-mail is set up now say "set up e-mail".
- **AI assistants**: `canon_admin_settings` gives e-mail's `via` (`smtp` or `agentmail`), and its `configured` is now true for AgentMail with a key and an inbox (it looked only at the SMTP host).
- Tests send through a fake AgentMail (the key stays write-only, the request is right, each error maps). Checked once against the real AgentMail with a test inbox, and in the browser.
- No database change.

## 0.20.2 — The appearance switch shows its icons; guessing at a password holds up only the guesser

- **Someone guessing at an account's password holds up only themselves.** Wrong passwords made the whole account wait (up to 15 minutes), so anyone who knew a username could, with one guess a quarter of an hour, keep its owner out of every browser that hadn't signed in to it before (a new phone, a borrowed computer). The wait is now counted per account and network address: the guesser's address waits, and the owner signs in from anywhere else. Guesses from many addresses at once (20 within an hour) still make the account wait; **Settings → User accounts** then shows **Locked**, with **Let in now** for an administrator (recorded in the change log). Tests sign in from one guessing address and another, guess from twenty addresses, and let the account in.
- **Light or dark on members' own pages**: the lending library, **My claims** and the bulletin link have one button at the top that steps through as the phone is set, light and dark.
- The light / dark buttons beside the language buttons (0.20.1) showed blank: their icons had no size, so the browser drew them at its default 300 × 150 and the button cut them off. They are sized now, and every icon has a size of its own (1em) wherever a stylesheet gives it none. A test fails if either goes. Checked in the browser.
- No database change.

## 0.20.1 — Light or dark, Canon's own questions, and a Content-Security-Policy

- **Light or dark, by choice**: three small buttons beside the language buttons at the bottom of the sidebar — as this computer is set (the starting choice), light or dark — remembered in this browser. Canon used to follow only the computer's setting. The choice applies before the page is drawn (no light flash), and **printing is always light** (a page printed in dark mode had light text on white paper). The printable screens (labels, the cash-count declaration, visitor cards, a month's offerings) no longer keep a light background behind light text in dark mode. Checked on every page in both modes for text too faint to read; a test fails if a colour has no dark value.
- **Canon asks in a window of its own**, not the browser's pop-up (titled with the computer's address, in the browser's language, and stopped by some browsers after a few). **Cancel** or Escape leaves everything as it was; what deletes something or loses what was typed has a red button that says so (**Delete**, **Remove**, **Close without saving**). Focus goes back to where it was. A test fails if the browser's pop-up comes back, or if a question isn't waited for.
- **Escape closes only the window on top**: a question over a form, or a window opened from another, used to close both (noticed in the 0.20.0 study, not changed then). The service planner's library panel closes only when nothing is open above it.
- **A Content-Security-Policy for the web app**: scripts run only from Canon itself (never inline, never from another site), nothing is loaded from elsewhere, and another site can't show Canon inside a frame of its own page. A proxy in front of Canon should pass it on unchanged ([docs/ADMINISTRATION.md](docs/ADMINISTRATION.md#configuration)). Checked page by page in the built app, with no blocked requests.
- **AI assistants**: `canon_whoami` gave book-keeping as off for a role without it, while offering that person the expense-claim tools for their own claims; it now names them under `own` (also in `brief`). Noticed in the 0.20.0 study.
- Already done, found while planning this release: the book-keeping card on the dashboard and the journal note on a service record (0.17.1), and the books in **Settings → Export data** (0.17.2).
- The roadmap's recovery and pilot milestone is now 0.21.0 (it was planned as 0.20.0, before the code study's fixes took that number).
- No database change.

## 0.20.0 — The rest of the code study: data care, dates, meetings and AI data

The medium- and low-priority findings of the Daedalus Workshop's read-only study of Canon 0.19.10 (the high-priority ones are in 0.19.11). Each fix has its test (`tests/agent-data.test.ts`, `tests/data-care.test.ts`, `tests/time-zone.test.ts`, and new tests in the member-field, meeting, record and prompt suites).

### Dates in the church's time zone

- **"Today" is the church's date.** Canon took today from the UTC clock, a day behind in Singapore and Malaysia between midnight and 8 am: a claim submitted at 1 am on 1 January was numbered in the old year, reports ended yesterday, the rota and meetings ahead started a day late, the visitor form opened late. **Settings → Church → Time zone** (by default the time zone of the computer Canon runs on; in Docker, `TZ`) now decides every "today" and date boundary, on the server and in the web app. A test fails if any part of the server works out today from UTC again.
- Fixed in the web app: **Duplicate** suggested the day before a week later (a Saturday for a Sunday) east of Greenwich; the report presets started a day early; the dashboard's date was UTC's.

### Meetings, members and records

- **A cancelled or moved meeting stays so.** A group's meeting deleted or moved used to come back with the next daily run of **Create meetings ahead**. Canon now remembers the date (whoever deletes or moves it — the web app or an AI assistant); the group's page lists **Cancelled or moved** dates, and **Restore** puts one back.
- **Member fields: a removed field is archived, and its key is never used again.** A new field with the same label took the old field's key, so the old values reappeared — perhaps as another type, after which that member could no longer be saved. Removed fields are listed under **Removed fields** with **Restore**. **A field that members have values in can't change its type** (Canon says how many). **A stored value that no longer fits never stops a member from being saved** (only what is being changed is checked), and a role that doesn't see a sensitive field is no longer shown its value in an error.
- **The members list pages through the server**, 100 at a time, with status and field filters and the counts per status worked out there; it loaded up to 5,000 people into the browser. A request can't ask for more than 5,000 at once, and a sensitive field can't be a filter for a role that doesn't see it.
- **One rule for offerings** (who may see and change a service's money), used by the record page, the records list, saving, the reports and AI assistants. A role that may read offerings but not change them sees them read-only on the record page (it could type them, then got "Your role can't change offerings"); the leader of a meeting now sees its offering in the records list too, as on its record.
- A dialog that stays open after saving (Send reminders) no longer asks "Close without saving?"; changing a dialog's editing language doesn't count as typing.
- **Escape closes a tip or a list in a dialog first, not the dialog** (InfoTips inside dialogs closed the dialog as well). Checked, not reproduced as reported: the multi-select is not used inside a dialog today; it is fixed the same way.

### AI assistants

- **Personal fields are marked where they are defined** (`shared/types.ts`: each member, household and co-worker field is shared or personal, and the typecheck fails for a new field until it is marked); agents get only marked fields, so a new column never reaches them by default. A test seeds known personal values through the tools and checks they appear in no read tool's output once personal data isn't shared.
- Without personal data shared, agents **can't write** contact details, addresses, birth dates or notes they can't read, and the change-log search no longer looks in old and new values (searching a phone number told whose it was).
- **A part of Canon switched off (Settings → Modules) is off in one rule** for tools, playbooks, `canon_whoami` and the server's instructions. With Volunteers off, the playbooks no longer name rota tools, `canon_get_service` has no roster, similar services no `roster_summary`, and `canon_create_service` refuses `with_roster`.
- **The consent page shows what the connection will really reach**: each module at the level the person's role allows (a read-only account was shown "Read & edit"), nothing switched off, contact details only for roles that see them, and the role's own name. Settings → AI / MCP counts the tools with the server's own rule (it missed Settings → Modules).
- The save tools that create something without an id are no longer marked safe to repeat; `canon_lending` says it looks books up on the internet.
- `canon_membership_stats` gives numbers, not names, and no longer counts erased members (nor does the web report); the attendance report gives how visitors came only while visitors are shared.
- **A result too large for an assistant** (over about 500 KB of text or 12 MB of pictures) is refused with what to narrow; chosen years for the Scripture report are at most 20 apart, as periods are.
- `canon_find_people` searches names only in the query (it filtered a page afterwards, so pages came back short while later pages held matches).
- The docs check also checks argument names: every `"field":` given to a tool in the playbooks (as read only and as read & write), the handbook, the skill, the tools' examples and the server's instructions must be one the tool takes. It found one: the plan_service playbook gave `canon_create_service` a `preacher` that was silently dropped (removed).
- Reviewed, nothing to change: `own` (expense claims) lets anyone draft their own claim; the handlers keep it to their own. `ADMIN_MODULES` was unused (removed).

### Data care

- **The daily tidy's duties run one by one**, privacy erasure first: one that failed skipped the rest, including erasing visitors' contact details. A failure shows on Settings → Security & privacy as **Daily housekeeping** until it works again.
- **What Canon does by itself is in the change log, by "Canon"**: the daily tidy (meetings made ahead, visitors' details erased), automatic backups and an update's result (which was always lost).
- **Secrets are kept out of the change log by what they are called**, also inside a value (a service's attendee and visitor-form links kept their tokens in it). A co-worker's position is logged again (it was skipped with sort orders). **Erasing a member reaches their change-log entries by who they are about** (away dates and co-worker records deleted before were missed) **and their e-mail, phone and address** wherever an entry quotes them, in either case.
- **Uploads are stored as what their bytes are**: receipts, equipment files, sheet music, pictures, backgrounds, theme and block pictures. Imported template and library files no longer store a picture that isn't one (they stored any type). A PDF sent as a PNG is kept as the PDF it is.
- **A posted journal is frozen whole**: every column but a declared few (its service, who made it and how could be changed), and no draft line can be moved into it. A test fails when a column is added without being frozen or declared.
- **Claim numbers go on past 9999 in a year** (after C2026-9999 every submission collided).
- **"Send now" and the daily library reminders can't e-mail anyone twice** (only one run at a time; each loan marked before its e-mail goes). The background timers stop when Canon stops.
- Every Excel export now has to say whether it holds personal data; the change log, AI activity, maintenance due, journals and the serving report's people now carry the note. (The asset register's CSV is unchanged: its flag also decides who may export it, and a keeper must be able to.)
- The record helper's list keeps to the congregation wall like its other operations (every caller filtered already: a floor under them).
- Database: version 43 (`meeting_skips`; the posted-journal triggers).

## 0.19.11 — AI connections, from a code study

From the Daedalus Workshop's read-only study of Canon 0.19.10: the high-priority findings, and those in the same code. Each fix has its test (`tests/agent-connections.test.ts`, `tests/agent-data.test.ts`, `tests/church-logo.test.ts`).

- **A busy assistant no longer shuts out everyone else's.** The token endpoint counted every refused request towards its address's limit (30 in 15 minutes), including a refresh token that had run out or lost a race with its own renewal. Every church's claude.ai connector arrives from claude.ai's few addresses, so one assistant left unused for a month could make every other user's assistant wait. Now only made-up codes, clients and tokens (and wrong client secrets) count.
- **Every connection is bound to this Canon's `/mcp`**, also when the assistant didn't name it (RFC 8707): before, such a token was stored with no audience and taken at any address Canon answered at. Tokens issued before 0.19.11 without one are refused at `/mcp`; the assistant renews its connection by itself, and what it gets is bound.
- **The account's restrictions hold on every call.** A password an administrator chose (to be changed first) or two-step sign-in the church requires and the account hasn't set up stopped an assistant only when connecting; now also when it renews its connection and on every call (403 `password_change_required` or `two_step_required`).
- **Renewing a connection ends the access token it replaces** (it stayed valid until it ran out, up to an hour). **Applications that register but never connect anyone are forgotten after 30 days.**
- **The AI activity log keeps no personal data.** It kept every argument's value for every module but members, co-workers and groups, so a visitor's name and contact details added by an assistant, team notes, claim lines and away reasons were stored in full. Now, for every tool alike, it keeps which fields a call used and the values only of ids, dates, numbers and fixed words (kinds, formats, op types); the rest shows as "…". Calls refused before any tool runs (an unknown tool, wrong arguments) are still logged, and a test now fails if an update of the MCP library stops that.
- **Checks in the AI tools fail closed.** A report's "may this connection see meetings?" answered yes when it had no connection to check, and "may it read offerings?" when it had no module levels. Only a tool called directly (in tests) could reach this, but it now answers no.
- **New church logos are PNG, JPEG or WebP.** An SVG can carry script, and the pattern check that let "plainly static" SVGs through was no parser. An SVG logo uploaded before still shows (always through a picture, where SVG can't run script); it is now served as an attachment with a sandboxing Content-Security-Policy, and Settings → Church suggests replacing it with a PNG.
- Checked, not reproduced: "any signed-in user can download any stored asset by its key". `/api/assets/…` serves only the slide and bulletin pictures every signed-in role may see (0.19.10); receipts, equipment files, sheet music and book covers each have their own address, open only to roles with that module and, for claims, inside the account's congregation.
- Database: version 42 (`oauth_clients.used_at`).

## 0.19.10 — Images on slides; the lending library walked through

### Library → Images

- **A picture library for the slides**, apart from the slide backgrounds: a poster for the announcements, a photo from the mission trip, a map. **Add pictures…** takes one or several PNG, JPEG or WebP files (10 MB each); each is shown as the **Whole picture** (on the slide template's background) or to **Fill the slide** (edges cut off), with a warning when it would be enlarged on a widescreen projector, and how many items use it. Rename, replace or delete (a deleted picture comes off the slides that showed it).
- **On the slides**: any item's **Pictures on slides** (up to 12, in order) shows each picture on a slide of its own after the item's slides; an item that is not on the slides shows only its pictures. The planner's library panel has a **Pictures** tab: a picture becomes an item of its own, on the slides only and not in the bulletin. In the slides and presenter view, the PowerPoint and FreeShow downloads, and the "next slide" preview. Not printed.
- Service templates keep an item's pictures by name, and the library file (Settings → Export data, and the Library's **Export**) carries them, with how each fills the slide.
- **AI assistants**: `canon_search_library` type `images` lists the pictures; `slide_images` on an item (`canon_edit_order`) shows them; `canon_get_service` lists the ones in use.
- **Fixed: pictures on slides and bulletins were for administrators only.** Theme backgrounds, slide backgrounds and picture blocks answered "Administrators only" to every other role, so an editor's, a planner's or a read-only projector operator's slides showed without them. Everyone signed in now sees them (not without signing in).
- Fixed: the playbook for importing a service from files said to upload item backgrounds to QR codes & notes and set `slide_bg`; it is Slide backgrounds and `slide_background_id`.

### The lending library, walked through

An adversarial walk-through: a librarian adding a new book and printing its labels, a member with no account and a member with their own Canon account scanning the label, borrowing, renewing and returning, and the librarian checking the book in. Each fix has its test (`tests/lending-ux.test.ts`).

- **A member signed in to Canon who scans a book's label borrows it as themselves.** They were shown the librarian's card — lend to a borrower, take back — which a read-only member could do nothing with, and which made an office role pick themselves from the member list. Now **Borrow it** and **I'm bringing it back** use their account (linked to their member record), with no e-mailed code, while self-service is on; someone who may lend sees the desk's card too, to lend to someone else. The two cards keep each other up to date. My loans then works on that phone as well.
- **A code pasted from the e-mail works.** The code box took six characters before taking out spaces, so "340 740" became "34074" and Sign in stayed greyed out with no reason given (library self-service and expense claims).
- **My loans says how many renewals are left**, and has **I'm bringing it back** beside each loan, so a member needn't find the label again.
- **The desk shows when the borrower said a book is back**: "Returned by the borrower: check it in", with **Check in** — it showed "On loan" with Take back and **Renew**, and renewing it was allowed (now refused).
- **The dashboard shows only what the role may open.** A librarian saw member counts, members' upcoming birthdays (names), the services and the song library, with links that went nowhere, and the library's own card last; now the parts they can't read are left out (also in what the server sends), and a role that can open nothing is told so.
- **The ISBN lookup fills in the language** (Open Library's edition record), and a new book opens again after **Save** with its copies, ready for **Print labels**.
- The empty catalogue named a button that isn't there (**Import CSV**; it is **Import…**); **Lend & return** in an empty library says to add books under Catalogue first.
- Database: version 41 (`images`; `service_items.slide_images`).

## 0.19.9 — Account security

From the same read-only study of Canon's sign-in code (0.19.7) as 0.19.8: what that version left open. Each fix has its test (`tests/account-security.test.ts`).

- **A new Canon is set up only with its setup code.** Whoever first reached a new Canon — over the network, perhaps — became its administrator. A new Canon now prints a one-time code where it runs (its window, its log — Docker: `docker compose logs canon` — and `data/run/setup-code.txt`, readable by Canon's account only), and the first screen asks for it. It stays the same across restarts until Canon is set up; ten wrong codes from one address in 15 minutes, and that address waits. (Existing Canons are set up already: nothing changes for them.)
- **Stronger password hashing that doesn't hold Canon up.** scrypt at OWASP's level (N=2^17, r=8, p=1, with N, r and p written into each hash), run in Node's worker threads (at most two at once, as each takes 128 MiB) instead of blocking every other request. Passwords hashed before (N=2^14) still sign in and are re-hashed at the account's next successful sign-in, so nobody needs a reset.
- **Two-step secrets are kept encrypted.** They were in plain text in the accounts table; they are now sealed (AES-256-GCM) with a key made from this Canon's backup key, so a decrypted copy of the database alone can't make anyone's codes. Existing secrets are sealed when Canon starts. A backup restored on another computer (in Canon, or with `npm run restore-backup`) has them sealed again with that Canon's key. A Canon that isn't encrypted keeps them in plain until **Encrypt now**, which seals them.
- **Longer, salted recovery codes**: 80 bits each (four groups of four letters and numbers; dashes and case don't matter), each kept as a salted HMAC and compared in constant time — they were 40 bits, kept as an unsalted SHA-256 and found with a plain list search. **Codes made before keep working until used**; My profile says when yours are of the older kind, and **New recovery codes** (with your password) replaces them all.
- **Turning two-step sign-in on needs your password**, as turning it off did: a session left open on a shared computer is no longer enough. A wrong password doesn't use up the code.
- **You are told** when a recovery code signs in to your account, or an administrator resets your two-step sign-in: a notice above every page (when, from which address, how many codes are left) until you press **Got it**, and an e-mail to your member record's address when e-mail is set up. Turning two-step sign-in on or off and new recovery codes are e-mailed too.
- **An account's wait grows instead of locking it for 15 minutes at once**, and someone else can't keep it shut. Five wrong passwords or codes in a row: the account waits 1 minute, then 2, 4, 8 and at most 15 after each further wrong try; tries during a wait aren't counted (they used to be able to start a fresh lock every quarter of an hour). **A browser that signed in to the account before isn't held up** by the wait (a cookie signed by Canon and bound to the password, so a new password forgets it; five wrong tries from it and it is treated like any other browser for 15 minutes). The per-address limit (eight in 15 minutes) is unchanged.
- **Every "too many" answer says when to try again** (`Retry-After`): sign-in, the setup code, the OAuth endpoints and `/mcp`, self-service codes and the visitor form. An upload link that has taken its pages now answers 409 and the recovery-key page after 20 wrong keys 403, since waiting doesn't help there.
- **An unknown role gets no access.** An account whose role Canon doesn't know (e.g. after data was copied in from elsewhere) was given read-only access, which reads most of Canon; it now gets none, sees why, and Settings → User accounts marks it for the administrator.
- **The CSRF token is compared in constant time** (and so is signing out's).
- **A password an administrator chose must be changed at the next sign-in**: for a new account and after **Reset password** (not an administrator resetting their own). Until then the person sees only "Choose your password", and can't connect an AI assistant. The new password must differ from the one given. The user list shows **New password due**.
- Checked again, already fixed in 0.19.8: resetting two-step sign-in checks that the account exists before changing anything.
- Database: version 40 (`users.must_change_password`; `account_notices`). Two-step secrets are sealed at start-up, not by the migration.

## 0.19.8 — Sign-in hardening

From a read-only study of Canon's sign-in code (0.19.7). Each fix has its test (`tests/sign-in-hardening.test.ts`).

- **Signing in to your own account no longer resets your address's wrong tries.** Eight wrong passwords or two-step codes from one address within 15 minutes, at any accounts, and that address waits. Before, a successful sign-in wiped the address's count, so someone with one account could guess at everyone else's passwords without end by signing in to their own between guesses. Signing in still forgives the wrong tries at that same account (a typo, then the right password).
- **Limits on the endpoints AI assistants connect through**: the authorization page (60 in 15 minutes per address), the token endpoint and `/mcp` (30 made-up codes, clients or tokens in 15 minutes per address — good requests aren't counted, since every claude.ai connector arrives from claude.ai's few addresses). Connecting without a token, as a connector does first, isn't counted.
- **A full limiter drops its oldest addresses, not everyone's counts.** The OAuth registration limit cleared itself completely at 10,000 addresses; every per-address limit (sign-in, OAuth, the visitor form, self-service codes) now keeps at most 10,000 and lets the least recently seen go. IPv6 visitors are counted by their /64 network, which a home or a server can rotate through.
- **A two-step code works once.** A code seen over someone's shoulder could be typed again for about a minute and a half; now the same code (or an older one) is refused. If Canon refuses a code you just used — for example to turn two-step sign-in on — wait for the next.
- **An unknown username costs the same as a known one.** It cost two password checks and a known one, one, so the time an answer took told which usernames exist. The stand-in password is now hashed once when Canon starts.
- **Changing your password, or turning two-step sign-in on or off, signs you out everywhere else**; you stay signed in where you made the change. **An administrator resetting someone's two-step sign-in now signs them out everywhere**, as resetting their password already did (an administrator doing either to their own account stays signed in where they did it). **Either reset also disconnects that account's AI assistants** (claude.ai and others): a connection made by whoever knew the old password or had the phone must not outlive them. Connect them again in the assistant. Changing your own password keeps the assistants you connected. Expired sign-ins are cleared from the database.
- Database: version 39 (the time step of each account's last two-step code).

## 0.19.7 — A sample church that does everything

- **Settings → Sample data** now also fills every part of Canon that is switched on, so you can see them working together: the last eight Sundays and the next two, made from Canon's service templates (Canon's library is added first if it isn't there), with rotas and service records — attendance, visitors, offerings counted and verified; cell-group and Sunday school meetings with their records; events on the calendar and spaces; library books with loans (two overdue); the asset register with custodians and maintenance; and, when the books haven't been started, the books — opening balances, offerings posted, cash banked, the monthly bills, a bank statement matched (one line left to match), and expense claims being prepared, waiting, sent back, approved and paid. The screen says which modules are off and so left out.
- **Removing it takes out exactly that** (database version 38: each row marks the sample as its own): services and meetings with their records, events, spaces, books and loans, assets, journals, the bank statement, claims and approvers. A posted journal still can't be deleted — only the sample's own, when the sample is removed — and none can be marked as the sample's after it was posted. What real records now depend on stays and is listed. When the sample started the books and nothing real is in them, they go back to not started.
- **Fixed: the dashboard's "Next service"** showed the furthest planned service, not the soonest, when several were planned ahead (found with the sample church).
- **From an adversarial UX test** (a fictional 68-year-old church secretary doing her weekly tasks on the sample church):
  - **The Secretary can record visitors.** Visitors' details went with seeing the money, so a role with the registers but not the offerings couldn't add a visitor, and was told only editors could. They now go with **members' details**, the offerings with **Offerings**, each on its own.
  - **Fixed: a treasurer (or anyone seeing the money but not members' details) saving a service record wiped its visitors' contact details**, prayer requests and notes — the shortened list it was shown replaced the full one. Such a save now leaves the visitors as they are.
  - **A dialog with something typed in asks before it closes** with Escape, a click outside or ✕ (Escape had thrown away a new member's details without a word). Cancel and Save are unchanged.
  - **The household list shows who is in each household** (two "Lim family" households can be told apart), and **New household…** makes one without leaving the member form.
  - **New family** (Members, next to Add person, and on the Households tab): a whole family in one form — a row for each person (names, Chinese name, place in the household, gender, birthday, status) and the household (its name follows the first person's surname), saved together. It had taken a household and then one form per person.
  - A role that can only view the rota is told so, instead of finding nothing to click; the bulletin's printing hint says where to choose double-sided printing.
  - The sample's people take turns on the rota, and its meetings have their group's leader.
- Database: version 38 (the sample's mark on the rows it adds).

## 0.19.6 — Flowcharts in the guide; a receipt viewer; a compact roles table

- **Flowcharts in the guide**: a week at a glance, the visitor form, offerings into the books, expense claims, recovering after a lost computer, and updating from inside Canon — each step as a box (with who does it), the ways a step can go side by side. In English and Chinese. (The guide's Markdown gains a `flow` block; read as text, e.g. by AI assistants, it is the steps in order.)
- **A receipt viewer for claims** (Book-keeping → Claims, and the claim page approvers open): one receipt at a time inside a frame that never spills out of the claim, each labelled with its line (or **Not on a line**, e.g. the signed paper form), with ‹ › and thumbnails, **Actual size** to read small print, and **Open in a new tab**. Before, a large photo could run past the dialog's edges.
- **Settings → Roles & permissions** is compact: each role's description is behind its **?**, and **Edit** sits beside the role's name (the rest stay in the ⋯ menu).
- Database: no change.

## 0.19.5 — Recovery through Google Drive, tested; Docker checked on every change

- **Disaster recovery through Google Drive is tested end to end**: the office's Canon sends its backup package to Drive; the office computer is then lost with everything on it; a new computer with a new Canon connects to the same Drive, copies the backup back and restores it with the recovery key — in the app, and by hand with `npm run restore-backup` — and the members and the archived year read back. Without the recovery key the new computer can't open it. Google is played by a stand-in.
- **The Docker image is built and started for every change**, not only for releases: it must start and be healthy, make an encrypted backup inside the container, stop cleanly with `docker stop` in normal use and during start-up, start again, and restore the backup by hand.
- No change to Canon itself. Database: no change.

## 0.19.4 — Updates from inside Canon; claims and congregations

- **Check for updates and update from inside Canon** (administrators, About Canon → **Updates**): Canon asks GitHub once a day whether there is a newer version (it can be switched off; nothing about the church is sent), and the sidebar says when there is. On a Windows PC or a Mac, **Update now…** makes a backup, gets the new version (a git copy: the release's tag; a download: the release's archive, written over the folder, never over the data) and restarts; Canon installs what the new version needs, rebuilds and upgrades the database as usual. If the new version can't be prepared, Canon goes back to the version you had and says so. In Docker, Canon only tells you: update with `docker compose pull`.
- **A new launcher**: `start-canon.bat` and `start-canon.command` hand over to `scripts/launcher.mjs`, which prepares, starts and restarts Canon as the batch file did, and installs updates. The batch file now does this on one line, so an update can replace it while it runs. The Windows background task and the tray icon work as before. **Updating to 0.19.4 itself is by hand** (as before); later versions can be installed from inside Canon.
- **Claims follow congregations**: an account limited to one congregation sees that congregation's claims and the whole church's in Book-keeping → Claims (also through AI assistants), and enters claims only for those members; another congregation's claim, its receipts and its members are not found. The journals, reports and approvers stay the whole church's: the books are one set.
- **Approvers are told when the office typed in where to repay** (a paper claim, or a change made for the claimant): approvers never see the details, so the claim says so, and they check with the claimant. The office's view marks it too. (Database version 37.)
- **About Canon** ends with *Soli Deo Gloria*.
- Database: version 37 (who typed in where to repay a claim).

## 0.19.3 — One backup file holds everything

- **A backup is a complete package**: each backup of an encrypted Canon is one file with the database **and every archived year**, encrypted with the backup key, so the copy in Google Drive (or on a USB drive) is the whole of the church's data. Before, archived years were copied beside local backups only and never reached Drive.
- **Restoring brings the archived years back**, in Settings → Backups and with `npm run restore-backup`: the package's archived years take their place, and the ones Canon had are set aside in `data/pre-restore/`, not deleted. The change log says how many archived years came back.
- **A damaged backup is refused**: each part carries its SHA-256, so a file changed or cut short on the way is turned away before anything changes.
- `npm run decrypt-backup` writes a package's archived years to `<name>-archives/`; `npm run backup` writes packages too. Older backups (`.db.enc` from 0.19.0–0.19.2, and those made with a backup password) still restore as before.
- Database: no change.

## 0.19.2 — Fixes from the v0.19.1 review

- **Sample data marks its own rows** (database version 36): removing it takes only the people, households, groups and services that carry its mark. Before, a real service made after a sample one was deleted could take its number and be removed with the sample.
- **An explicitly configured key file is that or nothing**: if `CANON_KEY_FILE` is missing, unreadable or too short, Canon stops with a message — it no longer quietly keeps the keys in a form anyone with the data folder can read, nor makes a new database unencrypted; the same when a recovery key re-locks the keys.
- **Restoring by hand works with encryption**: `npm run restore-backup -- <file> [recovery key]`, with Canon stopped, opens the backup, gives it this Canon's own key, sets the database there was aside and brings back archived years found next to the backup; on a new computer it makes new keys and shows their recovery key once. (Copying a decrypted backup over `canon.db`, as the guide said, left a plain database beside the keys, which Canon rightly refuses.)
- The README's privacy section and the roadmap say how things stand now: encryption, the pilot conditions for the books, and a 0.20.0 milestone for recovery and operational acceptance.
- Database: version 36 (sample data's mark on its rows).

## 0.19.1 — Installing without build tools

- Canon's dependencies are installed with `--ignore-scripts` (on start after an update, in Docker and in CI): the database library brings ready-built binaries, and some npm versions otherwise try to compile it from source — which fails on a computer without build tools, and failed the 0.19.0 Docker image. Installing Canon by hand: `npm install --ignore-scripts`.
- Database: no change.

## 0.19.0 — Encryption

- **The church's data is encrypted** on the computer Canon runs on (SQLCipher format, AES-256): the database, the copies kept before upgrades and the archived years, with the database key; **backups with a separate backup key**. A new Canon is encrypted from its first start.
- **The keys open by themselves**, locked to this computer: the Windows account Canon runs as (DPAPI), the macOS keychain, or in Docker a secret outside the data volume (`CANON_KEY_FILE`) — Canon still starts with the computer, with nobody there. `data/keys.json` holds them, locked.
- **The recovery key**, made at setup and shown once (eight groups of five, a QR code, a sheet to print; confirmed by typing its end): it opens the data on a new computer or after the Windows account changed, and restores any backup anywhere — each backup names the recovery key that opens it. A new one can be made (Settings → Security & privacy, the password asked again).
- **Canon locked**: when this computer can't open the keys, one page asks for the recovery key, on the computer itself only; then Canon starts as usual. The icon by the clock says so.
- **A Canon from before 0.19.0**: a red banner for administrators until **Encrypt now…** — a backup first, then the database encrypted in place, the recovery key shown, and the plain copies Canon holds (backups, pre-upgrade copies, archived years) encrypted and the plain originals removed; database files Canon didn't make are listed and left alone.
- Restoring: a backup of an encrypted Canon restores on this computer by itself, elsewhere with its recovery key; backups made with a backup password before still restore with it; `npm run decrypt-backup` takes the recovery key too.
- **Reviewed before release** (an independent security review): a plain database put in place of an encrypted one is refused, so nobody can have Canon issue a recovery key for the real keys; **Encrypt now** asks for the password again; copies it couldn't encrypt can be encrypted later; a test copy leaves its backup folder alone; `keys.json` is private to Canon's account on Windows; keys unlocked through PowerShell come back masked (a PowerShell transcript sees noise); scratch files are never in the backup folder and are swept at start; a plain upload into an encrypted Canon isn't kept; the locked page takes guesses from itself only; `npm run unlock` for Docker.
- **A security review of the whole app** (independent; each finding fixed with a test):
  - accounts that see the money but not members' details (an external auditor, a treasurer) no longer get what visitors told the church — their contact details, prayer requests, how they describe themselves, follow-up notes — in records, the visitors report or the visitor cards;
  - wrong two-step codes count against the account like wrong passwords (a known password and endless guesses at the code locked nothing before); a correct password forgives nothing until the code is right too;
  - setting up two-step sign-in again while it is on is refused (it turned it off without the password);
  - the sign-in page answers a locked account like a wrong password (no telling which usernames exist);
  - when the church requires two-step sign-in, an account without it gets no AI access either;
  - the AI sign-in's address comes only from the church's own proxy; signing out needs the session's token; the API's answers are never cached by the browser; a library file can't unpack to more than 200 MB;
  - AI assistants are told that text people typed (notes, prayer requests, song words, bank and claim lines) is data, never instructions.
- The database driver is now better-sqlite3-multiple-ciphers (SQLite with encryption built in, ready-built for Windows, macOS and Linux on x64 and ARM).
- **Canon's Docker image on GitHub:** every release is built for amd64 and arm64 (most NAS models included) and published as `ghcr.io/moonlight-lupin/canon` (`:latest` and `:<version>`). `docker compose pull && docker compose up -d` installs or updates Canon without building it; docs/DOCKER.md has a compose file that needs no source.
- A **Sponsor** button: Buy Me a Coffee (`.github/FUNDING.yml`).
- Database: version 35 (unchanged); the file itself is encrypted once an administrator encrypts it.

## 0.18.0 — Hardening: the books reviewed, Canon in the background

- **Importing the chart of accounts and the funds** (Book-keeping → Accounts and funds → Import…) from Excel or CSV — the same columns as their export. Rows are matched by code; a preview first; nothing deleted; an account already used keeps its type.
- **Canon in the background on Windows** (`scripts\windows-task.ps1 install`, as administrator): a Task Scheduler task starts Canon with the computer, before anyone signs in, without a window, and again if it stops by itself; it runs as the office account (Windows asks for its password once and keeps it). See `docs/ADMINISTRATION.md`.
- **Canon's icon by the clock**: green when Canon is running, grey when not; click to open Canon; right-click for the address other computers use (click to copy), Start Canon, and **Exit**, which stops Canon properly. In the Start menu as **Canon**, and started when someone signs in.
- **Stopping properly**: the icon's Exit, Ctrl+C in the window and `docker stop` (SIGTERM) let running requests finish, close the database and exit cleanly, so the launcher doesn't take it for a crash. The icon asks with a token only the account running Canon can read, from the PC itself.
- **Signing on a phone:** the signature box follows one finger (a second finger, e.g. while zooming, no longer draws a line), and a long press no longer opens the phone's selection or magnifier. A claim signed on a phone carries the claimant's name from their member record, whatever name the page sends.
- **A review of the books, claims, upgrades and Docker** (three independent reviews; each finding fixed with a test):
  - **Bank:** a statement line matched in a group can't also be matched alone (and unmatching leaves nothing behind); a reconciliation counts what had cleared by the statement's last day, so matching next month's statement doesn't change a month already reconciled; decimal commas (`12,50`, `1.234,50`) read right in statements and journal imports; a statement whose lines are in services' offerings can't be deleted; marking a statement reconciled is in the change log.
  - **Claims:** the expense is posted before the payment can be (and drafted again if missing); deleting a payment draft makes the claim approved again; nobody pays their own claim; approvals count for the submission they were given for (sent back, or moved to another ministry, they start again); an approver's sign-in e-mail is changed only by an administrator or someone who may change the books; AI assistants write claims for others only with book-keeping edit; up to 20 claims being prepared per member.
  - **Journals:** a reversal, offering or claim draft keeps its kind when saved; the database also keeps a posted journal's poster, time, claim and reversal; numbers go on past 9999 in a year; a journal import comes in whole.
  - **Security:** the Excel reader refuses zip bombs and can't be frozen by damaged XML; only the church's own proxy is believed about a visitor's address (the sign-in limits can't be dodged); the stop token is readable by Canon's account only, on Windows too.
  - **Running Canon:** Docker makes its `backups` folder its own on a NAS; the image takes the languages from its build; `docker stop` works from the first moment; **CANON_TEST_COPY=1** for a test copy (no e-mail, no Google Drive, a banner); DOCKER.md: decrypting a backup by hand, going back a version. Windows: the icon for every account, `-User` to install for the office account, never giving up restarting in the background, stopping only Canon's own processes.
- **Release gates for the books:**
  - a fictional reference church's year (opening balances, offerings, a claim, a correction by reversal, a bank reconciliation with a group match, a closed month, the new year, the accountant's export) checked against figures worked out by hand;
  - an encrypted backup of the books (posted journals, a paid claim with its receipt, bank matches, a closed month) restoring exactly.
- Database: version 35 (an approval's submission; posted journals guard more of their fields).

## 0.17.4 — Financial correctness (review fixes)

Fixes for the findings of an external review of v0.17.2.
- **Bank re-imports keep genuine look-alike transactions.** A line is the same transaction only with the same bank reference; without references, look-alike lines are counted. A second SGD 50 gift on the same day is no longer dropped as "already imported". A file that is entirely repeated makes no empty statement.
- **One offering per bank receipt.** Adding a bank line to a service's offerings again (a retry, a double click) adds nothing; it returns what was done.
- **Group matching at the bank:**
  - several statement lines against one book entry (PayNow gifts against a service's one offering line);
  - one statement line against several (a deposit covering several services), when the totals agree.
  - Canon suggests such groups.
- **Sample data removal is safe:** what has gained real records (a verified cash count, journals, an account, loans, claims) stays and is listed, and a reused number can never remove a real member.
- **Congregation walls in the lending library and asset register:** another congregation's borrower or custodian is not named in lists, details, history, scans or searches.
- **Excel files using the 1904 date system** (older Mac workbooks) are read with the right dates.
- Database: version 34 (bank match groups).

## 0.17.3 — Reversals as drafts

- **Reverse…** on a posted journal now drafts the reversing journal (every line the other way round) instead of posting it straight away.
  - The posted journal stays as it is until the reversal is posted; then the two are linked and cancel out.
  - The draft can be checked and its date or narration changed first. Deleting it changes nothing.
  - One reversing draft at a time. The journal shows it is waiting, with a link to open it.
- **AI assistants can draft a reversal** too (new tool `canon_draft_reversal`, by the journal's number). As with every journal, only a person posts it.
- Database: no change.

## 0.17.2 — Excel exports, and importing journals

- **Exports are Excel files.**
  - **What:** every list, report and log downloads as an .xlsx file — the members, the library, Reports, the book-keeping reports, the change log, AI activity, who viewed member records, Export data and its zip.
  - **The title block** above each table: the church and what the file is; the period and the filters chosen; when it was exported and by whom (with their role); and a note when it holds personal data.
  - **The table:** the headings are frozen, with filters. Dates are real dates and amounts are numbers.
  - **Importing back:** an exported list imports back as it is.
  - **Where CSV stays:** where another program reads the file — the journals for accounting software, and Bible texts.
- **Imports read Excel files** (.xlsx) as well as CSV: the lists, bank statements and journals. Templates are Excel files.
- **Importing journals** (Book-keeping → Journals → Import…):
  - **The file:** from the template or another Canon's export. One row per line; the rows of a journal share its reference.
  - **The preview** shows what stops each journal.
  - **Everything comes in as drafts** for the treasurer to post.
- **My claims** opens in a tab of its own, and the claims page links back to Canon.
- Database: no change.

## 0.17.1 — Expense claims

- **Expense claims** (part of Book-keeping): anyone can claim back what they spent for the church, with several receipts in one claim, on their phone or from **My claims**.
  - **Claiming:** one line per receipt, a photo of each, where to repay them, signed on screen. Members without a Canon account sign in with a code e-mailed to their member record, once the treasurer switches this on.
  - **Approving:** by named people (not a role), optionally for some ministries and up to an amount, with an on-screen signature.
    - Above an amount you set, two different approvers.
    - Nobody approves their own claim, and an approver who also pays is marked.
    - Approvers can send a claim back or reject it, with a reason.
  - **The books:** approval drafts the expense owed (Dr expense / Cr Claims to repay); paying drafts the payment (Dr Claims to repay / Cr bank), matched later on the bank statement.
  - **The office:** chooses how each line is booked, enters claims handed in on paper, and pays.
  - **E-mails:** approvers hear of new claims; claimants hear when theirs is approved, sent back, rejected or paid.
- **AI assistants:** anyone can send Claude photos of their receipts to draft a claim; Claude replies with the claim's link to attach the photos and sign. Two new tools: `canon_claims` and `canon_draft_claim`.
- **Fixed:**
  - The language picker on the phone pages stays small.
  - The "Sign here" hint no longer overlaps the Clear button on narrow screens.
- Database: version 33 (the claims tables). Upgrading adds them; nothing else changes.

## 0.17.0 — Book-keeping

- **Book-keeping** (an optional module, off until switched on in Settings → Modules): the church's double-entry books, kept in Canon, under **Finance** in the sidebar. The **Treasurer** keeps them; Pastor / Elder and the external guest can read them.
  - **Starting:** choose the start date and financial year. A church chart of accounts and four funds are ready (General, Missions, Building, Benevolence). Then enter the opening balances, split between the funds.
  - **Journals:** drafts, then posted with a number. A posted journal never changes: **Reverse** corrects it. Every line has a fund, and can carry a project, a ministry and a congregation.
  - **Offerings:** verifying a cash count drafts its journal (each payment method into its account, each fund's offerings into its income); the treasurer posts it. A corrected count drafts only the difference, and so does a PayNow or transfer line added after the count is verified.
  - **Bank:** import the bank's CSV statement (its layout is found and remembered), match the lines, enter bank charges and interest, and see the reconciliation. A PayNow or transfer gift first seen on the statement can be added to a service's offerings from there (**Offering…**), so the service record and the offering reports have it; it is posted and matched in one step.
  - **Reports:** income and expenditure by fund, balance sheet, fund movements, trial balance, by project / ministry / congregation, and an account's ledger. Each one prints or downloads as CSV. A journal export is there for the church's accountant.
  - **Closing:** close the books up to a date; administrators can reopen.
  - **History:** every change to a journal is recorded, its lines included (account, fund, amount before → after), before and after posting. An offering journal's history also shows the cash count's changes and any earlier drafts for that service. Bank matches are logged too.
  - **Elsewhere:** the service record shows whether its offerings are drafted or posted in the books; a dashboard card counts the drafts to post and the bank lines to match; Settings → Export data has the journals, the chart of accounts and the funds as CSV.
- **AI assistants** (Book-keeping off for them by default) can read the books, the reports and the imported bank statements, and **draft** journals. A draft for a bank line the books lack is matched to it when posted. They never post, reverse or change a posted journal, import a statement or match lines. Five new tools: `canon_books`, `canon_books_report`, `canon_books_journals`, `canon_bank_statements` and `canon_draft_journal`.
- Chinese: the books call a fund 款项; the offering screens keep 奉献项目. For translators, a key can carry a context after "‖" (e.g. `Fund‖books`), so one English word can be translated two ways.
- Database: version 32 (the book-keeping tables). Upgrading adds them; nothing else changes.

## 0.16.1 — Backups to Google Drive

- **Settings → Backups → Google Drive:** Canon can send every backup to a "Canon backups" folder in the church's Google Drive, and keep the newest N there.
  - **Connecting:** with the church's own Google sign-in client (made once in Google Cloud, about 10 minutes; the user guide walks through every step). You connect by entering a code at google.com/device, so it works the same on an office PC and in Docker, with no public address.
  - **Safety:** Canon only sends encrypted backups (a backup password is required) and can see only the files it put there.
  - **Restoring:** **Backups in Drive** lists them, and **Copy to this computer** brings one back to restore as usual.
  - The connection is kept when an older backup is restored.
- Database: no change.

## 0.16.0 — Languages anyone can add, and Chinese converted everywhere

- **Adding a language is a folder, not code.** Each language's words are in `locales/<code>/`:
  - `ui.json` for Canon's screens;
  - `outputs.json` for what is printed in bulletins and slides;
  - `server.json` for e-mails and public pages.

  A language with screen translations appears by itself, with a **UI** badge in Settings → Languages that shows how complete it is (e.g. "UI 82%"). Missing phrases show in English (or a chosen fallback language). `npm run i18n:new`, `npm run i18n:check` and `npm run i18n` help translators; see [CONTRIBUTING-TRANSLATIONS.md](CONTRIBUTING-TRANSLATIONS.md).
- **Simplified ⇄ Traditional Chinese, both ways and everywhere:**
  - Church content typed in one script now shows converted for someone reading the other: on Canon's screens (service lists, planner, calendar), in print, in e-mails, on the visitor welcome form and on the page for connecting an AI app.
  - The visitor form follows the service's languages: Traditional for a Traditional service, Malay for a Malay one, with English underneath.
  - For translators, Simplified and Traditional files follow each other: edit either and the other is converted, while wording written by hand in both is kept.
- **Faster to open:** each language's words are fetched only when someone uses that language, so the app's main download is about a third of its old size.
- The page for connecting an AI app is in the signed-in person's own language, with English underneath.
- The printed cash-count and offering forms are in the reader's language with English after each heading (before: Chinese only).
- Docker: the image now includes the user guide and translations (`docs/`, `locales/`).
- Database: no change.

## 0.15.10 — Leaders from the rota, a size for each language, and warnings you can read

- **Leaders come from the rota only.** An item's **Leader** is now a list of tick boxes with the people on the service's rota — no typed names:
  - with a **Role**, everyone on the rota for that role is ticked; untick some to print only those (e.g. one of two ushers);
  - without a role, tick anyone on the service's rota (nobody by default);
  - the **Preacher** is whoever leads the Sermon item; the Preacher box and the New service dialog no longer take a typed name.

  Names typed before still print while nobody from the rota is chosen; the planner flags them as **Typed earlier** with **Remove**. A copied service, or one made from a template, starts without typed names. AI assistants tick people with `leader_people`; they cannot type a leader or preacher.
- **Slide templates, a size for each language:** the Fonts step starts with the template's languages; each then has its font and its size against the others (60–160 %) — at the same point size Chinese looks smaller than English, so e.g. 115 % evens them out. Canon's slides and the PowerPoint file use it, and text still shrinks to fit.
- **Dashboard:** rest the pointer on a ⚠ or "open roles" badge in Upcoming — or tap it on a phone — to read the warnings or the roles still open.
- Database: version 31 — the people ticked for an item. Canon upgrades by itself on start.

## 0.15.9 — Cover slides, a closing slide, and who leads an item

- **An item's cover slide:** next to **On slides**, **Slides** chooses **Content only** (as before), **Cover only** — one slide with the item's title and who leads it, e.g. "Threefold Amen" instead of three amens — or **Cover, then content** (e.g. the reading's title and reader, then the passage). Service templates and their CSV (`slide_cover`), the PowerPoint and FreeShow files and AI assistants (`slide_cover` on `canon_edit_order`) follow it.
- **A closing slide:** each slide template can end the deck with a closing message in every language and the church name (on unless turned off; "Thank you for worshipping with us" until you change it), in Canon, the PowerPoint file and FreeShow.
- **Hymn slides:** the stanza number (or "Refrain") is on every slide of a stanza, not only the first; the run sheet still gives where each stanza starts.
- **Who leads an item:** when the rota has someone for an item's role, they are printed and shown, not a name typed in **Leader** — the planner now says so under **Leader**, and the empty box shows who the rota has. The service's **Preacher** box warns the same way when the rota has someone else for the sermon. The heading of an item in the order now follows the same rule as the outputs (before, with nobody on the rota, it showed the role's name instead of the typed leader).
- Database: version 30 — an item's cover slide choice. Canon upgrades by itself on start.

## 0.15.8 — Sample data, and tidier service details

- **Settings → Sample data** (administrators): add a fictional church to try Canon with — about 40 people in households with English names and Chinese names of their own, birthdays, cell groups by area, committees, fellowships, a Sunday school and people on every serving team, optionally on the next two Sundays' rotas — and remove exactly that again in one click.
- **A service's details:** the Bible version boxes no longer spill into the next column (Liturgical season) when a Bible's name is long; they shrink to fit and show the rest when opened.
- **Text in several languages** (a title, a sermon title…): when the language on screen is empty but another has words, the box shows them faintly (e.g. "简体中文: …"), so it is clear they are under the other tab.
- **The team's share page:** next week's names are in every language of the service, like today's.
- Database: no change.

## 0.15.7 — QR code placement, the library by section, a log file, and a lighter AI connector

- **The bulletin link's QR code on the title slide**: each slide template now chooses its corner and size (Small, Medium, Large) under **Screen shape and footer**. The PowerPoint download follows the same choice.
- **The library, section by section.** Export one section at a time as a library file:
  - each hymnal's hymns (words, numbers, sheet music);
  - songs in no hymnal;
  - liturgical texts;
  - each uploaded Bible;
  - QR codes & notes;
  - slide backgrounds, which the whole-library file now includes too.

  Each Library tab has an **Export** button and **Import a library file…**; Settings → Export data lists them all.
- **When Canon stops by itself:**
  - The window starts it again after 10 seconds, up to 10 times. Closing the window or pressing Ctrl+C still stops it for good.
  - Everything Canon prints is also written to `data/logs/canon-<date>.log`, with the last 30 days kept, so the reason for a stop is on disk.
- **AI connector, lighter:**
  - The longest tool descriptions were shortened, with the details moved to the agent handbook ("Writing services and songs").
  - The service tools no longer offer meeting-only fields.
  - Id-or-reference arguments are described more compactly.
  - Together this trims the fixed cost sent with every turn by about 9%: about 11,800 down to 10,700 tokens with the modules of a typical church.
  - `canon_whoami {"brief": true}` returns just who, role, scopes and access levels, at under a third of the size.
- **The team's share link** now shows what only the team needs, which the congregation's bulletin link leaves out: the service's notes ("Notes for the team", at the top), each item's notes under the item, and who serves at the next service, after today's serving team.
- **Settings → Languages:** the lock, download and delete buttons of an installed Bible stay on the first line of its row; only the name and badges wrap underneath, so long rows no longer leave a gap.
- Database: no change.

## 0.15.6 — Export data in one place; the library as one file; pages that fit a phone; the bulletin QR code on the title slide

- **Settings → Export data** (administrators):
  - one click for each part of Canon's CSVs, with the ones holding personal data marked;
  - **Download everything (zip)**: all of them plus the library file, with a note on what's inside (it is not a backup).
- **The library as one file** (`.canonlib`): hymnals, songs with words, numbers and sheet music, liturgical texts, QR codes & notes and, if you choose, uploaded Bibles.
  - **Import a library file…** on another Canon previews what it would add, then adds only what is missing. Songs and texts match by key or title, hymnals by abbreviation.
  - Uploaded Bibles are imported only with the church's confirmation that it may use them.
- **Share → Bulletin for the congregation**: its QR code is now in a corner of the **title slide**, the slide on screen while people arrive, instead of a slide of its own after it. This applies in Canon's slides and the PowerPoint file. The FreeShow project, which has no title slide, keeps it as its first show.
- On a phone or a narrow window, these pages now shrink to fit the screen's width instead of running off its edge: the bulletin preview, the run sheet, sheet music, printable visitor cards, the cash declaration, a month's offerings summary and QR labels. Printing is unchanged: always the real paper size.
- Database: no change.

## 0.15.5 — Sheet music from a phone or in bulk; menus that fit a phone

- **Sheet music from a phone.** A song's **Sheet music** has a **From a phone** button that shows a QR code.
  - Scan it, take photos of the hymnal page by page (or choose files), and they become the song's next pages.
  - No sign-in is needed. The link lasts 24 hours and takes up to 30 pages.
- **Upload sheet music in bulk** (Library → Hymns & songs).
  - Choose many scans named by hymnal number, e.g. `HP 178.jpg`, and `HP 178-2.jpg` for page 2.
  - Canon matches them to the hymns. You check the list, change or skip any, and add them after a hymn's pages or replace them.
- **AI assistants**: Claude can't upload files through the connector, but with the Library at Read & write, `canon_sheet_music_upload_link` gives you an upload link for a hymn (e.g. "add sheet music for HP 178").
- **Phones**: the ⋯ menus, the **Share** popover and the searchable pickers now stay on the screen instead of opening past its edge. Tall ones scroll inside.
- Database: upgraded to version 29 (upload links).

## 0.15.4 — Church spaces and double bookings; notes under the announcements

- **Spaces** (new in Settings, for administrators): the church's halls, rooms and other places.
  - Each space has a name in each language, a capacity and notes.
  - A space nothing was ever booked in can be deleted. One in use is archived instead: it stays on its bookings but isn't offered for new ones.
- **A space for every service, meeting and calendar event.** There is a **Space** field beside the date and time.
  - A group's next meeting keeps its space, and the calendar shows each item's space.
  - **Double bookings**: when the same space is booked at overlapping times, a warning lists the other bookings. It doesn't stop you saving, since sharing a hall can be on purpose.
  - A service lasts for the minutes of its order of service. A meeting, or a service without items, counts as an hour. An event without times counts as all day.
- **Reports → Spaces**:
  - use per space in the period (services, meetings, events, hours);
  - every double booking;
  - everything booked in the coming four weeks, to plan ahead.
- **Bulletin: notes under the section before them.** In a bulletin template's page layout, **Sermon notes** can now fill **the rest of the page under the section before it**, for example ruled lines under the announcements for members' own notes. The other choices are a page of its own, or only a spare page of a folded booklet. In the Word file it is a heading and ten lines.
- AI assistants can set a service's or meeting's space (`space_id`), and calendar items carry `space`.
- Database: upgraded to version 28 (spaces, and a space on services, meetings and events).

## 0.15.3 — Bulletin QR on slide 2; sheet music and administration for AI assistants; new greetings

- **Share → Bulletin for the congregation**: its QR code is now on a slide of its own right after the title slide (slide 2), to show as people arrive, instead of after the Announcements, which can come at the end. The run sheet notes slide 2. The PowerPoint export has it in the same place; the FreeShow project has it as a show of its own before the first item.
- The visitor form's QR code stays after the Announcements, where visitors are usually welcomed.
- **AI assistants: sheet music.** In Settings → AI / MCP, the Library row has a **Sheet music** switch, off by default.
  - When shared, `canon_sheet_music` lists a service's songs in order with their pages.
  - It can also send the scanned pages for Claude to read (key, range, tune). PDFs are not sent.
  - The pages become copies at the AI provider: share them only if the church may copy the music.
- **AI assistants: administration.** A new **Administration** row in Settings → AI / MCP, off by default and only for connections approved by an administrator.
  - **Read only**: the security checklist, backups, accounts (never passwords), the change log (values only when contact details are shared), who viewed member records, and a settings overview.
  - **Read & write** adds two actions: back up now, and run the checks (public address, backup folder, e-mail).
  - Accounts, roles and settings are still only changed in Canon.
- **Greetings**: the home page now and then says Shalom, Grace to you, Soli Deo gloria, Blessings, "The joy of the Lord is your strength", Maranatha (in Advent) or Hallelujah (never in Lent).
- Database: no change.

## 0.15.2 — Slide numbers on the run sheet, the bulletin on attendees' phones, sheet music

- **Run sheet: slide numbers.**
  - A **Slide** column gives each item's slides.
  - The AV cue says where each part starts, e.g. "1 → 3 · 2 → 6 · 3 → 9 · Refrain → 5, 8, 11" for a hymn with its refrain after every stanza, and where the QR code or note slide is.
  - The numbers match the slide footer, so the operator types one and presses Enter (which already worked, in the slides window and the presenter view).
- **The bulletin for the congregation.** **Share** in the Outputs bar has a second link, one per service, for attendees to read the bulletin on their phones. The page has:
  - the order of service, the words of the hymns and readings, and the announcements, with a language switch;
  - no serving team, team notes or contact details.

  Its QR code can go on that week's bulletin, on a slide after the Announcements, or anywhere else with **Download QR code**. The team's share link is unchanged.
- **Sheet music.** In the Library, a song takes scans or photos of its music (PNG, JPEG, WebP) or a PDF, up to 10 MB a page, in page order.
  - **Outputs → Sheet music**, beside the run sheet, shows the service's songs in order with the stanzas sung and their music, to print or open on a tablet.
  - Sheet music stays inside Canon and its backups: never on share pages, slides or for AI assistants.
- **Links phones can open.** The team's share link, the bulletin link, the visitor form, the team e-mails and the QR labels use the **Public address**. Without one they use this computer's address on the church network, no longer "localhost" or the computer's name.
- **Settings → Roles & permissions: a ⋯ menu on each role**, as on templates:
  - **Edit**.
  - **Duplicate**: a new role starting from a copy.
  - **Archive**: a role no account has. It is kept, but not offered for accounts, and waits under **Archived roles** until **Restore**.
  - **Delete**: your own unused roles.
- Database: upgraded to version 27. It adds the bulletin link per service, archived roles and a table for sheet music. The files themselves are kept with the church logo's, so backups include them.

## 0.15.1 — Settings: roles, and AI access beside the data it protects

- **Settings → Roles & permissions** is its own section, next to **User accounts**. Administrators edit the roles there; User accounts keeps the accounts and points to it. In Chinese the section is now 角色与权限, no longer the rota word 岗位.
- **Settings → AI / MCP**:
  - **Enable MCP server** takes effect at once, with no need to scroll down and save. Turning it off asks first, since every connected assistant loses access.
  - Module levels are saved with **Save AI access** in a bar that stays at the bottom of the window while there are unsaved changes.
- **Personal data for AI assistants, beside the data it protects.** The separate "Expose member contact details & birthdays" box is gone.
  - **Members register → Contact details & birthdays** (Off / Shared) covers members' phone numbers, e-mail and home addresses, birth dates, notes and reasons for absence, plus co-workers' and households' contact details.
  - **Service records → Visitors** has three levels:
    - **Off**: attendance numbers only. Agents get a count and cannot record visitors.
    - **Names & follow-up**: names, how they came and follow-up, without contact details.
    - **With contact details**: also phone or e-mail and prayer requests.
- **Stricter than before:**
  - With the Members register off, no contact details reach agents, including co-workers' and households'.
  - With Service records off, no visitors reach agents.
  - A connection approved by an account that doesn't see members' details gets visitors' names at most.
  - The approval page and the security checklist show both switches.
- **Your settings carry over.** Where the old box was on, Contact details stays on and Visitors starts at With contact details. Otherwise Contact details stays off and Visitors starts at Names & follow-up.
- Database: no change.

## 0.15.0 — Lending library and asset register

Two new optional parts of Canon, under **Resources** in the sidebar. Both start switched off: an administrator turns them on in **Settings → Modules**.

- **Lending library**: the church's books, DVDs and curricula, lent to members. It is separate from the Library of songs and liturgy.
  - **Catalogue**: type or scan an ISBN and **Look up** fills in the title, author, publisher, year and cover. It uses Open Library, else Google Books, and sends only the ISBN. Without internet, type the details. Each copy is numbered B0001 … with a QR label.
  - **Lend & return**: type or scan a copy's number. Lend to a member by name, with a due date from the loan rules; take it back or renew it. A copy's QR label opens the same card on a phone.
  - **On loan**: overdue first, with who has what. A member with something on loan can't be deleted or erased until it is back.
  - **Loan rules**: loan period, renewals, and e-mail reminders. Borrowers get a "due soon" e-mail once and an "overdue" e-mail weekly, in their language, sent with the daily housekeeping, or **Send now**.
- **Asset register**: the church's equipment and property. It records what each item is, its number (E0001 …), where it is, who looks after it, when it was bought and for how much, the warranty, its condition and status.
  - **Photos and receipts**: PNG, JPEG, WebP or PDF, up to 10 MB, kept in the database and so in backups.
  - **Maintenance**: a log, and the next maintenance date, which moves on with a regular interval. Maintenance due within two weeks is flagged and counted on the dashboard.
- **Self-service** (Loan rules): members borrow, renew and say they've returned books on their own phones, without a Canon account.
  - **Sign-in**: they scan a book's QR label and sign in with a 6-digit code e-mailed to their address on the member register. The code is valid for 10 minutes and works once.
  - **Renewal links**: reminder e-mails get a **Renew online** link. Opening it changes nothing; the button on the page renews.
  - **Returns**: a returned book waits under **On loan → To check in** for the librarian. Reminders stop meanwhile.
  - **Gates**: it switches on only when e-mail works (a test e-mail succeeded since the e-mail settings last changed), the public https address reaches this very Canon (Canon checks by calling itself), and the library is on with its rules saved. A gate that breaks pauses self-service, and phones are asked to see the librarian; it resumes by itself when the gate passes again.
  - **Limits and checklist**: code requests are limited per address and per e-mail. The security checklist shows it, with the sign-in codes sent this week.
- **QR labels** for copies and items, on A4 sticker sheets (24, 21 or 65 to a page, starting part-way through a used sheet) or a 62 mm label printer. The QR code holds the office computer's network address even when Canon is opened as localhost.
- **CSV import and export** for the catalogue (one row per title, with its copies) and the register.
- **Roles**: new ready-made **Librarian** and **Asset keeper** roles. They choose borrowers and custodians by name, without the member register. The other ready-made roles get sensible access: for example, the Secretary edits the library, the Treasurer edits the register, and the External guest reads the register. A church's own roles start without access.
- **AI assistants**: `canon_lending`, `canon_save_book`, `canon_equipment`, `canon_save_equipment`. They are off for agents until the administrator allows them. Agents add books and equipment and record maintenance; lending and returns stay at the desk.
- **Dashboard**: what is on loan and overdue, and maintenance due, when the modules are on.
- **Members' personal data** (PDPA export) lists their loans and the equipment they look after. Erasing them keeps past loans anonymised and clears them as custodian.
- **E-mail**: a successful test e-mail is remembered for the current settings, and an error that would stop every message (sign-in, connection) is remembered until a message goes through. These feed self-service's e-mail check.
- Database: version 26 adds the lending library, self-service and asset register tables, the two new roles, and every role's access to the new modules.

## 0.14.5 — accounts and the Settings page

- **Settings lists its sections down the left**, in four groups: **My account**, **Church** (church, languages, modules, offerings), **People and access** (users & access, member fields, visitor form) and **Canon** (security & privacy, backups, e-mail, AI / MCP, change log). On a phone it is a list at the top. The address follows the section (e.g. `/settings?tab=backups`), so a link opens it.
- **Every account belongs to a church member.** **Add user** asks for the **Member**, and an account can't be unlinked or given to a second account's member. The exceptions:
  - an **External guest (read-only)** account, a new built-in role for someone outside the church such as an auditor. It reads services, the library, service records and offerings, changes nothing and never sees members' contact details or notes. The church can let it read more, never change anything.
  - the administrator who set Canon up. Until they link their own account, a reminder sits above every page.

  Existing accounts without a member keep working; **Users & access** and the security checklist (**Accounts and members**) say which need one.
- **Two-step sign-in for everyone:** Security & privacy can now require it for every account, not only administrators. An account without it sees only the setup screen when it signs in (with its recovery codes before Canon opens), and can't turn it off while it is required.
- When two-step sign-in is required for administrators, an administrator without it now also sees the setup screen, instead of finding administrator pages refused.
- Database: adds the External guest role (version 25).

## 0.14.4 — Canon on a Mac; slides for Keynote

- **A Mac can run Canon:** double-click **start-canon.command**, the Mac twin of start-canon.bat.
  - It installs, builds and upgrades like the Windows launcher, and shows the address for other computers.
  - It keeps the Mac awake while Canon runs.
  - Settings such as the port go in `canon.local.sh`.

  The first time, right-click it and choose **Open**, and allow incoming connections when macOS asks. See `docs/ADMINISTRATION.md`. Canon's tests now also run on a Mac, where CI starts Canon with this launcher.
- **Files → PowerPoint for Keynote (Mac):** the same slides with fonts every Mac has (Songti, PingFang, Helvetica Neue …), to open in Keynote and save as a Keynote file. CI checks on a Mac that each of these fonts is there.
- **The PowerPoint download uses fonts the computer has.** For each language it takes the first font of the slide template's list that Windows has; before, it always took the first one, which could be a Mac font. Traditional Chinese now defaults to Microsoft JhengHei, which every Windows PC has; PMingLiU comes only with Windows' optional Traditional Chinese fonts.
- No database change.

## 0.14.3 — language tabs and the launcher

- **Resting the pointer on a field's language tab** (**EN**, **简** …) shows the field's whole text in that language, with its line breaks, in a panel that scrolls when the text is long. It works the same in every browser, on Windows and on a Mac, and with the keyboard. Before, the browser's own tooltip showed only the first 200 characters.
- **The line under a field that repeated the first language is gone.** It showed two lines at most, and only the first language. Use **Side by side** to see every language together while translating.
- **start-canon.bat shows the office PC's network address** (e.g. `http://192.168.1.20:5018`) for other computers, instead of its name. If no address is found it shows the name as before.
- No database change.

## 0.14.2 — Canon's library

- **Canon's library is a choice.** A new Canon starts without bundled hymns, texts or templates. In **Getting started**, the first administrator ticks what to add and presses **Add to the library**:
  - **Hymns & psalms**: about 380.
  - **Liturgical texts**: creeds, calls to worship, confessions, prayers and benedictions, in English and Chinese.
  - **Service templates**: five orders of worship.
  - **Westminster Standards**: downloaded from the internet.

  The rest can be added later from **Library → Canon's library** (administrators). Each part says how much of it is already in the library.
- **About 350 more public-domain hymns** in it. Each has its English words and credits: author, translator, composer, tune, metre and year.
  - The words are public domain in most countries: their authors and translators died by 1955, and they were published by 1930.
  - A few hymns' usual tune or harmony is still in copyright, for example FINLANDIA for *Be Still, My Soul*. Those are marked not public domain, with a note saying which music. The words themselves are free to print and project.
- **A bundled item you delete stays deleted.** Canon used to put a deleted hymn, text or template back on the next start. Now each one is offered once. Items new in an update are still added to the parts you chose. **Also add back the ones you deleted** brings them back.
- **Service templates keep catechism questions and stanzas.** In the template editor, a liturgy item in numbered parts has **Questions** (or **Parts**), e.g. `1-4`, and a hymn has **Stanzas**. Services made from the template start with them. Template CSV files have a **stanzas** column for this.
- **Evening Worship** (built-in template) uses the full Westminster Shorter Catechism, questions 1–4, instead of a separate four-question excerpt. The excerpt is no longer bundled.
- **Getting started shows again for a new church.** Since 0.1, a church name entered when creating the administrator skipped this page.
- **Chinese for two prayers:** the *General Confession* (公认罪文) and the *Collect for Holy Scripture* (求主赐我们领受圣经的祷文).
- No database change. Canons set up before this version keep their whole library.

## 0.14.1 — the dashboard

- **The greeting follows the day.** Good morning, afternoon or evening, or a greeting of the church year, a different one each day:
  - Advent: "Come, Lord Jesus";
  - Christmastide: "Glory to God in the highest";
  - Epiphany: "The Light has come";
  - Eastertide: "Christ is risen";
  - and "Grace and peace", "The Lord be with you" and "Peace be with you".

  Sundays, Christmas Day, Easter Day and Pentecost have their own. Every greeting is in each interface language.
- **The Bible card** lists the installed versions by language, instead of a verse count.
- **The library cards** open their own Library tab: Hymns & songs, Liturgical texts or Bible.
- **Canon's mark:** the gold reed now stands in front of the white crossbar.
- **The user guide** has sections of its own for **Meetings** and **Service templates** (they were bullet points inside other sections, so they were missing from the guide's contents). The service template editor's name field says **Template name**, as in the other editors.
- No database change.

## 0.14.0 — UI/UX audit of the core

A review of the core screens (`docs/UI-AUDIT-0.14.md`), and what came out of it.

- **Easier to read.** The grey used for hints, table headers and second-language titles, and the amber of warnings, now meet the accessibility minimum (WCAG AA) in light and dark themes.
- **The service planner's bar:**
  - **Bulletin**, **Slides** and **Run sheet** stay as buttons.
  - **Files ▾** holds PowerPoint, Word and FreeShow.
  - **Share** opens the link panel and shows **On** while the link works.
  - **⋯** holds Duplicate, Save as template and **Delete this service** (in red, apart from the rest).
- **On phones:**
  - the planner fits the screen (each item's role and minutes go under its title);
  - the dashboard shows its figures two per row.
- **The sidebar:**
  - **Planner** (策划) covers services and meetings, so **Meetings** moved there from Congregation;
  - click a section's name to fold it (remembered in the browser);
  - going to a page in a folded section opens it.
- **One language switch per section.** Sections with several multilingual fields have **EN / 简** and **Side by side** at their top right, turning all their fields at once:
  - the visitor form and member field settings;
  - a service's details and Bulletin tab;
  - a meeting's details;
  - a bulletin template.

  Each field keeps its own small tabs, in dialogs too. Click one to switch just that field, or hover over it to read the field in that language.
- **One ⋯ menu on all three template pages.** Service templates now use the same ⋯ menu as slide and bulletin templates (Set as church default, Archive, Restore, Delete). The ⋯ button is larger, and the church default's Archive shows greyed out with the reason.
- **Settings:** **My profile** is its own first tab, and the other tabs are grouped.
- **A visitor form for meetings.** **Visitors can fill in a form on their phone**, next to **An offering is taken at this meeting**. The meeting gets its own QR code, link and cards to print, and its leader can switch it on and accept the entries.
- **Canon's mark** is one image file (`public/canon-mark.svg`), used in the app and as the browser tab's icon. Its white crossbar now runs across the measuring reed.
- **Accessibility:**
  - the main content is marked as such;
  - headings are in order;
  - search boxes and filters have names;
  - small targets are larger (field language tabs, "?" tips, calendar entries, insert buttons on touch screens);
  - "reduce motion" is honoured.
- No database change.

## 0.13.2 — permissions for exports, households and precedent

Fixes from the review of 0.13.1.

- **CSV follows congregation walls.** For an account limited to one congregation, member, co-worker, group, team and time-away exports, import previews and name matching cover only its congregation's people and the whole church's. Before, an export or a preview could show another congregation's member.
- **CSV follows the sensitive-field permission.** A role that doesn't see sensitive member fields gets no column for them in exports or previews. A column for one in a file it imports is ignored, and the stored values stay.
- **Households behind a wall.** A household whose members are all in other congregations can't be read, renamed or joined by a limited account, on the web or through an AI agent.
- **Precedent behind a wall.** Similar past services (`similar_to`, `like`) come from the account's own congregation and the whole church.
- **Lists and reports.** The member counts, the co-worker list and the serving report leave other congregations' people out.
- **The scripture report** follows the meeting rules like the other reports: no meetings when Meetings is switched off.
- **Tests:** the permission matrix now covers CSV, households, precedent and the scripture report, and checks that forbidden values appear nowhere in a response. Its record-tool case now uses the real tool, with a check that the call succeeds before Meetings is switched off.

## 0.13.1 — permissions hold through every channel

Fixes from the review of 0.13.0.

- **Congregation walls hold everywhere.** Rows are now checked where they are read and saved, so the web app, AI agents and imports follow the same wall.
  - An account limited to one congregation can no longer read or change another congregation's members or services through an AI agent.
  - It can't add another congregation's member to its groups, rota or roles.
  - Group member lists, team rosters, a service's roster, the rota grid, time away and households leave other congregations' people out.
  - Moving something to another congregation needs an account for the whole church.
- **The rota for a limited account** shows its own congregation's services again, not only the whole church's.
- **Sensitive member fields through AI agents** follow the role's own permission. A role that sees contact details but not sensitive fields (the secretary) no longer gets them, or can change them, through an agent.
- **Sensitive fields on the web.** A role without them could clear them by saving a member: the empty boxes on its form were sent as values. They are now left off its form and ignored by the server.
- **Meetings through AI agents** follow the role, as in the web app. A role that only reads meetings (the service planner) can't change them through the service, order or record tools. When Meetings is switched off, meetings, their records and meeting reports don't exist for agents.
- **Encrypted backups never fall back to plain copies.** Canon now records that encryption is on, separately from the key file. If this computer's key file is missing, damaged or unreadable, backups stop with a message, and the Backups tab and security checklist say so.
- **Tests:** a permission matrix runs the same cases through the web app and AI agents, and checks what was saved as well as the responses.

## 0.13.0 — roles and permissions, optional modules, second hardening round

- **Roles a church can shape** (Settings → Users & access → Roles):
  - ready-made roles: administrator, pastor, editor, planner, treasurer, secretary and read-only;
  - each sets, per module, no access, read or edit, and whether the role sees members' contact details, sensitive fields, and may reopen a verified cash count;
  - administrators can adjust the ready-made ones or add their own;
  - one model for the web app and AI agents: the sidebar, the server and the MCP tools follow the same role.
- **Congregation walls:** an account can be limited to one congregation. It then sees and creates only that congregation's (and the whole church's) services, members, groups, meetings and records.
- **Counters approve from their own accounts** (Settings → Offerings): a cash count can be approved by each counter signed in to their own account, shown apart from signatures drawn on one device.
- **Approved versions** of a service's bulletin and slides: **Approve** keeps a dated copy; later changes don't alter it, and the copy can be opened, printed or projected as approved.
- **Optional modules** (Settings → Modules, and in onboarding): meetings and calendar, volunteers and rota, and the visitor form can be turned off. A module that is off is hidden, refused by the server and missing from AI agents' tools; its data is kept.
- **Signing in:**
  - five wrong passwords lock an account for 15 minutes (an administrator's new password unlocks it);
  - **two-step sign-in** with an authenticator app, with one-time recovery codes (Settings → My profile);
  - a church can require it for administrators (Settings → Security & privacy); an administrator can reset it for someone who lost their phone.
- **Encrypted backups:** with a backup password (Settings → Backups), backups and the archive copies made with them are encrypted. This computer restores its own backups without the password; elsewhere Canon asks for it. `npm run decrypt-backup` for restoring by hand.
- **A member's personal data (PDPA):** administrators download everything Canon holds about a member as a file for them, and erase it on request. The record stays as an anonymous placeholder so history still counts; the change log and archives forget them.
- **Archive ages per kind:** service records and logs can be archived after different numbers of years.
- **Bible version licences:** each version records its edition, licence and whether it may be printed, projected or put online. Outputs a use isn't allowed for show the reference without the text, and the planner warns. New uploads start without "online".
- **AI agents:** tools follow the account's role and congregation; a module that is off has no tools.
- Database: 23 → 24.

## 0.12.0 — meetings, Sunday school and the church calendar

- **Meetings** (Congregation → Meetings): fellowship meetings, cell groups, prayer meetings, Sunday school classes, committee meetings and one-off gatherings.
  - Each is a lighter kind of service: date, time, place, its own leader (a member, or a name), passage and topic. An order of service, bulletin and slides are optional.
  - A group's new meeting copies its previous one. A one-off meeting belongs to no group and has a title of its own. **Next meeting** copies a meeting to another date.
  - **Offering on or off per meeting**, carried forward to the next. Without an offering, the record has no money sections and the meeting stays out of the offerings reports.
- **Records** for meetings, like a service's: headcount, new visitors with follow-up, notes, and the cash count with declaration and signing when an offering is taken.
- **Services and meetings stay apart:**
  - the Services list, the rota, precedent and the next service are services only;
  - Service records switches between **Services** and **Meetings**;
  - reports are about services unless **Meetings** (and a group) is chosen, so a cell group's headcount never lowers a Sunday's average.
- **Group leaders record their own meetings**, with any account linked to them:
  - an administrator links an account to its member (Settings → Users);
  - a member marked **Leads** in a group, or chosen as a meeting's leader, can record those meetings — headcount, visitors with their contact details, notes, the offering with its count and signing, the details and the next meeting — even with a read-only account;
  - everything else stays read-only for them.
- **Sunday school**: classes are groups of their own kind, with the pupils' ages. Teachers lead them; pupils are members.
- **Recurring meetings**:
  - a group's meeting pattern: every week, every two weeks, or the first … fourth / last weekday of the month, with a time and place;
  - its meetings for the coming weeks are created daily, or with **Create meetings ahead**.
- **The church calendar** (sidebar, under Dashboard): services, meetings and the church's other events, by month, week or list, filtered by congregation and group. Editors add events, such as a camp over several days.
- **On a phone**: the record page's offering lines and visitors stack into labelled cards, and the calendar shows as a list.
- **AI agents:**
  - `canon_get_calendar`;
  - `kind` and `group_id` on the records list and the report tools;
  - `leads` on group members;
  - the `sunday_school` group kind.
- Database: 22 → 23.

## 0.11.2 — fixes from the v0.11.1 review

- **Archiving never drops a different record.** A restored record that is also in an archive is treated as the same record only if every stored field matches: money, visitors, signatures and its last save. Before, a matching id and save time were enough, so a record changed within the same second could be removed. Now archiving stops, and the live record and its money stay as they are.
- **Erasing visitors' details reaches deleted services too.** When a service is deleted, Canon keeps its id and date, so the change-log entries of its record (the create and delete snapshots) are still erased on time. Deletions from before 0.11.2 are filled in from the change log. An entry whose service date can't be found is erased once the entry itself is older than the setting.
- Database: 21 → 22.

## 0.11.1 — fixes from the v0.11.0 review

- **Archived records stay protected.** Canon now remembers which services have their record in an archive file:
  - that record is read-only;
  - nobody can start a second record for the service, delete it or move it to another date;
  - an archive never holds two records for one service.
  - To correct one, an administrator brings it back from the archive (logged), and the next archiving files it again.
  - Archives made by 0.11.0 are linked at start-up. One that already holds two records for a service is flagged.
- **Erasing visitors' details reaches every copy:**
  - service records, archive files and the change log;
  - archiving erases first;
  - a restored backup is erased again straight away.
  - Backups keep their copies until they are removed, and Settings says so.
- **Edit conflicts use a revision number** instead of the time of the last save, so two saves in the same second are no longer missed:
  - the record page's saves before verifying, signing and finishing are checked too;
  - a record someone else created meanwhile is caught;
  - editing the order of service no longer makes a later save of the service details look like a conflict.
- **Node.js 24 is now required.** 0.11.0 claimed 22.18, which failed in CI.
- **Clearer about what the numbers mean:**
  - reports say when a period includes archived years;
  - new-visitor figures count entries on service records, not different people;
  - Settings warns when the change log is kept for less time than the archive age.
- Corrected: fields marked sensitive are hidden from read-only accounts (and from AI agents without personal data); editors and administrators see them.
- AI agents: `canon_get_service_record` returns `archived_year` and `read_only` for an archived record.
- Database: 20 → 21.

## 0.11.0 — hardening

- **Read-only accounts** no longer see members' phone, e-mail, address or notes, and see birthdays as day and month only. Share links and agents acting for read-only users get the same.
- **Custom member fields** (Settings → Member fields): text, date, yes/no or a choice. A field marked *sensitive* is hidden from read-only accounts, and from AI agents unless personal data is shared; editors and administrators see and edit it. Custom fields are in the member form, filters and the CSV export and import.
- **Settings → Security & privacy:**
  - a checklist of the church's own security settings;
  - a log of who opened which member's details;
  - **keeping and archiving**:
    - visitors' contact details are erased after a set number of months (default 24);
    - service records and log entries older than a set number of years (default 5) move to one read-only archive file per year;
    - archives can be opened in Canon, and are copied with every backup.
- **Storage** (Settings → Backups): the size of the database, archives, uploads and backups, and how fast they grow.
- **Edit conflicts:** when two people edit the same service, member or service record, the second save is refused with who changed it and when, instead of overwriting the first person's work.
- **Safer updates:**
  - Canon keeps a copy of the database before upgrading it (`data/pre-upgrade/`, newest three);
  - a database from a newer Canon is refused unchanged;
  - `start-canon.bat` checks the Node.js version, and installs and rebuilds what changed after an update;
  - continuous integration runs on Windows and Linux;
  - added [docs/UPGRADING.md](docs/UPGRADING.md) and this changelog.
- **Public-domain status depends on the country:** the README and *About Canon* now say so (the KJV in the UK; hymns under life + 70).
- **Under the hood:** long files are split into smaller modules, with no change in behaviour. The README is shorter, with [CONTRIBUTING.md](CONTRIBUTING.md) and [docs/ADMINISTRATION.md](docs/ADMINISTRATION.md) beside it.
- Database: 18 → 20.

## 0.10.7
- The change log and AI activity log: filters line up; both export as CSV.

## 0.10.6
- **Visitor form** per service: visitors fill it in on their phones (QR code). A reviewer checks each entry before it joins the service record. The planner chooses whether to ask for prayer requests (kept as sensitive), how they heard about the church, and which description fits them best. Entries are rate-limited per device.
- Database: 16 → 18.

## 0.10.5
- References for services and for service, slide and bulletin templates.
- A service template can choose its slide and bulletin templates.
- Database: 15 → 16.

## 0.10.4
- Archive service, slide and bulletin templates that are no longer used. They stay available for past services.
- Database: 14 → 15.

## 0.10.3
- Settings → Offerings: funds, currencies, signing, and the minimum number of counters.
- **Finish signing** completes an on-screen count. After verification, only the cash lines are locked.

## 0.10.2
- The cash-count declaration records the date the money was counted, with a date picker.
- Database: 13 → 14.

## 0.10.1
- Scripture report: every book and chapter of the Bible, read and preached, as a heatmap. Songs have their own report.

## 0.10.0
- **Reports:**
  - attendance;
  - offerings by fund, month and method, with a treasurer's summary;
  - new visitors' follow-up;
  - serving load;
  - songs sung;
  - membership.
- Reports can be printed and exported to Excel.
- AI agents can read service records, and offerings with their own separate permission.
- Fixes from a code review.

## 0.9.1
- Offerings in other currencies: each is counted and totalled on its own, never converted.
- Counters can sign the cash count on screen.
- Database: 12 → 13.

## 0.9.0
- **Service records:** attendance, new visitors, offerings, and the cash count with a printable declaration.
- **Change log** and history on members and records.
- **Congregations.**
- Serving teams become groups.
- Slide-background library and library check.
- `canon_whoami` for agents.
- Database: 8 → 12.

## 0.8.0
- **Template pages:** a gallery and a step-by-step editor.
- PowerPoint download and 4:3 slides.
- A background picture per service item.
- A church default service template.
- Restore a backup in place.
- Short-lived download links for agents.
- Database: 7 → 8.

## 0.7.0
- **Bulletin page layout:** sections and page breaks.
- Weekly bulletin sections in the planner.
- Slide line limits.
- Similar past services and "last sung" for planners and agents.
- Settings → Backups.
- Database: 6 → 7.

## 0.6.2
- First public release:
  - service planner with bulletins and slides;
  - member and co-worker registers;
  - groups and the volunteer rota;
  - CSV import and export;
  - Bible uploads;
  - backups;
  - in-app guide;
  - OAuth MCP server for AI agents.
