# Production audit of Canon 0.22.0, 13 layers

How Canon stands against the 13 layers a production application is usually judged by, from the screens to recovery. For whoever decides whether a church can rely on Canon. What to try on your own computer or NAS first: [ACCEPTANCE.md](ACCEPTANCE.md).

| | |
|---|---|
| Release | **0.22.0**. This report describes that release only; a later one may differ |
| Code read | Commit 2e36993 (0.21.9 with the first work for 0.22.0), December 2026. The findings below were fixed after it |
| How | Three AI reviewers (Claude Fable 5.2) read the code, a third of the layers each, without seeing each other's work. Where they could, they proved a finding by running it on a Canon of their own with made-up data. The maintainer's AI assistant then read the code behind each finding before changing it. Three more reviews by the same model, each on a fresh copy, checked the fixes |
| Not done | No outside firm took part. Nothing was run against a church's live Canon, Google, or a real NAS |

**Weights.** High: loss or exposure of data or money, or a way past a permission, in realistic use. Medium: a wrong result, an outage or a failed recovery that a church could plausibly meet. Low: minor, unlikely, or a hardening step.

## Result

The audit found **1 high, 20 medium and 26 low** findings. The high one, all the medium ones and most of the low ones are fixed in 0.22.0. The rest are listed under [Known limits](#known-limits), with the reason.

Three layers had gaps: sign-in and permissions (4), rate limiting (9), and errors and logs (12). "With the fixes" is the maintainer's judgement, not a second verdict by the reviewers.

| # | Layer | As audited | With the fixes | In short |
|---|---|---|---|---|
| 1 | Frontend | Good with conditions | Good with conditions | What people type is shown as text, never run as script. Two people editing one order of service can still overwrite each other |
| 2 | APIs and backend logic | Good with conditions | Good | Posted journals can't be changed by any route. An import no longer guesses at an unclear amount |
| 3 | Database and storage | Good with conditions | Good | The database, archives and backups are encrypted. Deleting a congregation is all or nothing |
| 4 | Sign-in and permissions | **Gaps** | Good | Every address is read one way before a role is checked |
| 5 | Hosting and deployment | Good with conditions | Good with conditions | Only a known proxy is believed. Plain http on the office network stays the church's choice |
| 6 | Cloud and compute | Good with conditions | Good | Limits on memory, connections and time |
| 7 | CI/CD and version control | Good with conditions | Good with conditions | Only the newest tested release becomes `latest`. Updates aren't signed yet |
| 8 | Security and isolation | Good with conditions | Good | Congregations don't see each other's names |
| 9 | Rate limiting | **Gaps** | Good | Tries count as they arrive; one visitor can't shut sign-in for all |
| 10 | Caching | Good with conditions | Good | A restore clears what Canon remembered about roles |
| 11 | Load balancing and scaling | Good with conditions | Good | One process by design. A backup no longer holds Canon up |
| 12 | Error tracking and logs | **Gaps** | Good | Failing backups are shown to administrators and e-mailed |
| 13 | Availability and recovery | Good with conditions | Good | Backup, restore, archive, encryption and upgrade survive being cut off |

## What was fixed

### High

| Layer | Was | Now |
|---|---|---|
| 4 | The check of a role's limits and the part that answers a request could read an unusually written address differently. A signed-in person could get past their role or their congregation | Both use one reading of the address, and ids must be plain numbers. Tests try the routes role by role |

No sign that this was used is known. It needed an account on that Canon.

### Medium

| Layer | Was | Now |
|---|---|---|
| 2 | An amount with one dot and three digits (`50.375`) was imported as 50,375.00 | An amount that can mean two things is reported with its row, never guessed at |
| 3 | Deleting a congregation could stop half way once posted journals carried it | All of it or nothing; refused while posted journals carry it |
| 3 | An account limited to a congregation saw the whole church once that congregation was deleted | Refused while accounts are limited to it |
| 3 | A member's personal data export and erasure left out their expense claims | Both cover them: see [Erasing a member, and the auditors](#erasing-a-member-and-the-auditors) |
| 5 | Any computer on the local network was believed about where a visitor came from | Only a proxy on the same computer, in the same Docker network, or listed in Settings |
| 5 | The office network's address is plain http, and no document said so | Documented, with two ways to close it. The public address tells browsers to use https only |
| 6 | Anyone could make Canon hold memory with uploads, without signing in | The link is checked before the upload is read; connections and their time are limited |
| 7 | Any version built became `latest`, an old one too | Only the highest finished release does, after its tests pass |
| 7 | 12 known weaknesses in packages, and nothing looked for them | Updated; two remain (below). The tests check for critical ones |
| 8 | An account of one congregation could learn names from another by way of a new meeting | Checked when the meeting is made |
| 9 | Wrong passwords sent together were all let in before the first was counted | Counted as they arrive |
| 9 | Where all visitors share one address, a few wrong passwords shut everyone out | A shared address has its own, wider limit |
| 10 | After a restore, accounts kept the rights from before it until Canon restarted | Cleared with the restore |
| 11 | A backup stopped Canon while it ran, and needed about five times the database's size in memory | It runs beside Canon, in small pieces |
| 12 | Nobody was told when automatic backups failed | A banner for administrators, and an e-mail after the second failure in a row |
| 13 | Archiving could lose a year of service records if Canon stopped at its last step | A backup first; the archive is checked before anything leaves the database |
| 13 | A restore brought ended sign-ins and AI connections back | It ends them all, except the administrator's who restores |
| 13 | After an interrupted upgrade, the copy from before it was soon thrown away | The first copy is kept until the upgrade has finished |
| 13 | After a crash, the restore command said Canon was still running | It asks a lock that ends with Canon |
| 13 | The recovery key was shown only after all old copies had been encrypted, and could be missed | It is shown first; the copies follow in the background |

### Low

- **Imports and books:** all dates in one journal file are read the same way; shared-out foreign cash adds up to the cent; the books can't be "reopened" when nothing is closed; a member's rota roles are saved all or nothing.
- **Sign-in:** asking for a sign-in code takes as long for an unknown address as for a known one; `npm run reset-admin` helps an administrator who is locked out and has no colleague.
- **Files and pages:** the browser no longer keeps receipts after sign-out; a page left open over an update reloads itself; a book cover is only fetched from the places covers are kept.
- **Running Canon:** a second Canon on the same data is refused; the container has a memory limit and can't gain rights; sign-in problems on a full disk are reported as such; an update cut off by a power cut goes back to the version before; the Storage panel holds Canon up at most once an hour.
- **Errors and logs:** answers no longer hold system messages or folder names; refused sign-ins are logged; logs are tidied daily; a missing or damaged key file is explained, with the way out; the security checklist is right about encrypted backups.
- **Backups and restores:** each backup is read back; a restore is prepared fully before it takes the data's place; restoring on a new computer shows the new recovery key even after a failed first try.

## Reviews of the fixes

The fixes were reviewed three times. No review found anything high. Together they found 8 medium and 37 low faults, in the fixes or beside them. The medium ones are all fixed:

| Layer | Was | Now |
|---|---|---|
| 5 | In Docker, anyone who came through Docker's own gateway was believed about their address | The gateway is believed only when it is listed in Settings |
| 6 | Unfinished requests of up to 2 MB each could be held open without signing in | 100 KB and 30 seconds for someone not signed in |
| 8 | An account limited to one congregation could learn another member's name and e-mail address by making them a claims approver or a team member | Such a member is not found |
| 8 | Text written by outsiders could talk an AI assistant into changing where a member's sign-in codes go, or drafting claims in their name | It can't change a member's e-mail address. Its drafts for another member wait for the office. Outsiders' words are marked as such |
| 13 | When Google ended Canon's access, copies to Drive stopped without a word | The banner and the e-mail say so until it is connected again or switched off |
| 13 | An archiving cut off at its first step left an empty file, which stopped later archiving and the end of a restore | An empty file is passed over, and filled the next time |
| 3 | After erasing a member, the change log still named them beside their masked claims | The history of their claims is masked too |
| 3 | Erasing a member also changed the history of another member with the same name | Entries are found by whose claim they are about, not by name |

Most of the low ones are fixed too; the rest are under [Known limits](#known-limits). What was changed after the third review has automated tests, but no review of its own.

## Erasing a member, and the auditors

Erasing a member's personal data has to leave the books in order. Since 0.22.0:

| Kept on every claim the member submitted | Masked or removed |
|---|---|
| Its number, so that none is missing; amounts, lines and receipts | The name, masked: Alan Tan becomes `AXXX TXX` |
| Who approved it, when, and their notes | The drawn signature |
| Payment date, reference and journal | Where they were repaid |
| When and how it was signed, and the fingerprint made then | |

- The claim itself says when the data was erased, for as long as the claim is kept.
- A claim still waiting for approval or payment has to be settled first, with its payment posted. One that was never submitted is deleted.
- The history of these claims in the change log is masked in the same way.
- The fingerprint can't be worked out again from the claim: where to repay was part of what was signed.
- Claims the member approved for others keep their name and signature as approver.
- **Posted journals keep the full name,** because they can't be changed. An auditor can follow a claim to its journal.
- Receipts, the scan of a claim signed on paper, and words typed on a claim may show the name too. They aren't masked.
- If another member has the same name, log entries outside these claims that only quote the name stay as they are.
- In a small church, initials and the length of a name can still point to a person.

## What was tried and held

- **Screens:** script hidden in melodies, slide styles and forms comes out as text. Exports guard against formulas.
- **Books:** a posted journal couldn't be changed; a closed period refused every way of posting into it; the reports agreed with each other across a year end.
- **Encryption:** none of the made-up names, notes or addresses could be read in the database, its archives or a backup.
- **Roles:** nine roles on 66 ordinary addresses received nothing beyond their role.
- **AI assistants:** they kept to the role and congregation of the person they act for, and lost access when that person's account changed.
- **Recovery:** an empty second Canon was brought back from one backup file and the recovery key; damaged and cut-short files were refused. After Canon was killed with four people saving, all 1,417 confirmed saves were there.
- **Size:** with ten years of made-up records, common pages and reports took under 0.2 seconds, and exporting everything about a second.

## Known limits

| Limit | Why it is left |
|---|---|
| Two people editing the same order of service or journal draft can overwrite each other | Needs a design: a warning, or merging |
| Importing the same journal file twice makes its drafts twice | They are drafts, looked at before posting |
| An update is checked by its version, not by a signature | Needs signed releases |
| Someone could keep guessing a member's 6-digit phone code, slowly | A growing wait could shut members out |
| Waits after wrong passwords end when Canon restarts | Restarting needs the computer itself |
| Docker doesn't restart a container that hangs | Docker marks it as unhealthy, but restarting it needs a tool beside Canon |
| A new version that starts and then stops isn't undone by itself | [UPGRADING.md](UPGRADING.md) says how to go back |
| Restoring a very large uploaded backup takes as much memory | Administrators only; the restore command can be used instead |
| Docker keeps the keys beside the data unless `CANON_KEY_FILE` is set | See [DOCKER.md](DOCKER.md#encryption-keys) |
| The one-time setup code is in the log until Canon is set up | It is useless afterwards |
| An approved claim can only be paid, not cancelled, so one approved by mistake holds up erasing its claimant | Needs a way to cancel an approval that keeps the books right |
| Whoever adds a proxy's header to their own requests gets the wider limit for wrong passwords: 100 tries in all instead of 8 | Each account's own wait still applies |
| How AI assistants react to misleading text was checked in the code, not by trying it on a model | The limits are in Canon, not in the assistant |
| The recovery key is shown once, and Canon doesn't check that anyone kept it. If the page is closed too early, make a new key in Settings | Asking for its last characters needs a step of its own |
| A backup of an unencrypted Canon with a backup password isn't read back after it is written | An encrypted Canon's backups are; encrypting is what Canon asks for |
| Two package warnings remain (`image-size`, through the PowerPoint library) | The only fix offered is an old, incompatible version. No way to reach it was found |

## Checks

- **Automated tests:** the high and most medium findings have tests of their own, which run on every change.
- **By hand, in a browser, with made-up data:** the banner for failing backups and for a Google Drive whose access has ended, checking a claim drafted by an AI assistant, the proxy setting, encrypting a Canon, restoring a backup, and erasing a member who has a paid claim.

## Not looked at

- Docker on a real NAS, a Mac, and the Windows background task: [ACCEPTANCE.md](ACCEPTANCE.md) has these checks.
- Sending to the real Google Drive, a real mail server, and a real proxy in front of Canon in Docker.
- A real power cut, a disk that is really full, and data on a network share.
- A penetration test by people.
