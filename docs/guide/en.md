# Canon user guide

Canon helps the church office plan the Sunday service, print the bulletin, project the slides and keep the registers. This guide follows the weekly routine. Labels in **bold** are exactly what you see on screen.

> **Tip:** Everything you type in one language can be typed in each of the church's languages. Simplified and Traditional Chinese convert automatically everywhere — on screen, in print, in e-mails and on public pages such as the visitor form — so type Chinese only once. Where a dialog or a section has several such fields, the language switch at its top right (**EN** / **简** …) turns all of them to one language at once, and **Side by side** shows every language together. Each field also keeps its own small language tabs: click one to switch just that field, or rest the pointer on it to read the field's whole text in that language without switching.

## Getting started

### First sign-in

1. Open Canon in your browser (on the office PC: `http://localhost:3000`; other computers use the address Canon's window (or its icon by the clock) shows, the office PC's network address such as `http://192.168.1.20:3000`). If the router gives the PC a new address, the window shows the new one; your IT helper can reserve a fixed address for it in the router. The number after the colon is the port: to use another one, your IT helper puts a line such as `set CANON_PORT=5018` in a file `canon.local.bat` next to `start-canon.bat`.
2. The first time, Canon shows **Welcome to Canon**. Type the **Setup code**: Canon shows it where it runs — in its window, or in its log (on Docker or a NAS: `docker compose logs canon`) — and keeps it in the file `data/run/setup-code.txt` until Canon is set up. Only someone who can see that can make the first administrator, so nobody else on the network can set up a new Canon first. Then choose the **Worship languages** (primary first), type the **Church name**, then your **Display name**, **Username** and **Password** (8 characters or more).
3. Press **Create administrator**. You can switch the interface between **EN**, **简体中文** and **繁體中文** at the top.

### Languages and Bibles

Next comes **Getting started**: **Modules** (the parts of Canon your church uses), **Canon's library**, **The recovery key**, and the same panel as [Settings → Languages](/settings).

**The recovery key.** Canon encrypts the church's data on the computer it runs on, from the first start: the database, its copies and the backups can't be read without Canon's keys. The keys open by themselves through the Windows account Canon runs as (on a Mac, the keychain), so Canon still starts with the computer with nobody there. The **recovery key** is the way back in if that computer or its account is lost, and it restores the church's backups on any computer. Press **Make the recovery key**: Canon shows it **once**, as eight groups of five letters and numbers with a QR code. **Print** it (or write it down), keep the sheet away from the computer — with the church's important papers or in a safe — tick that you have, and type its last five characters. **Finish setup** waits until then.

**Canon's library** is optional: tick what to add and press **Add to the library**. Nothing is added unless you do, and the rest can be added later from [Library](/library) → **Canon's library**.

- **Hymns & psalms**: about 380 public-domain hymns, metrical psalms and service music, with English words and credits.
- **Liturgical texts**: creeds, calls to worship, confessions, prayers and benedictions, in English and Chinese.
- **Service templates**: five orders of worship that use those hymns and texts.
- **Westminster Standards**: the Shorter and Larger Catechisms and the Confession of Faith (English), downloaded from the internet.

Then:

1. **Worship languages**: tick your languages; the first is the primary language. A **UI** badge means Canon's own screens are translated into that language too (with how much, e.g. "UI 82%"), so staff can use Canon in it; the others are for services only. Anyone can add or improve a language without programming: see `CONTRIBUTING-TRANSLATIONS.md` in Canon's files.
2. **Bible**: for each language, press **Download & import** for a public-domain Bible (KJV, 和合本 and others) and choose the **Default version**.
3. **Bulletins & slides**: choose the **Languages printed and projected by default** (up to 3) and the **Bilingual layout** (**Side by side** or **Stacked**).
4. Press **Finish setup**.

> **Tip:** Licensed Bibles (ESV, 和合本修订版, 新译本…) can be uploaded later with **＋ Add a Bible**. See [Bibles](#bibles).

### Church details and logo

Open [Settings](/settings) → **Church**: the church name, **Church logo** (**Upload logo**: PNG, JPEG or WebP, up to 2 MB; an SVG logo uploaded before 0.19.11 still shows, but Canon no longer takes SVG, which can carry script: replace it with a PNG), address, **Contact line** (printed on the bulletin), **CCLI licence number**, **Default start time** and **Time zone** — what “today” is in Canon: the date of claims and journals, reports up to today, the rota and meetings ahead, when the visitor form opens (by default the time zone of the computer Canon runs on; in Docker, the `TZ` setting). Press **Save**.

Below it, the **Public address**: the https address people reach Canon at from the internet. Phones away from church use it for the visitor form, the bulletin and share links, links in e-mails, members' claims and the lending library's self-service, and AI assistants such as claude.ai connect through it. Ask whoever set up the tunnel or reverse proxy (e.g. Cloudflare Tunnel) for it, paste it, press **Check** (Canon calls itself through it to make sure), then **Save**. Leave it empty if Canon is used only on the church's own network: links then use this computer's network address and work only there. (Before 0.21.0 it was under Settings → AI / MCP.) If the tunnel or proxy runs on **another computer**, open **The tunnel or proxy runs on another computer** below and enter that computer's IP address; otherwise Canon takes everyone who comes through it for one visitor, and a few wrong passwords make them all wait.

### Several congregations {#congregations}

If one church has several congregations — for example English, Chinese and Indonesian services — add them under **Settings → Church → Congregations** (**Add congregation**): a name, a **Short label** for badges (EN, 华, ID), a colour and the **Languages of its services**. Then:

- services, service templates, members and groups can each belong to a congregation (the **Congregation** field in their form);
- **Services**, **Members**, **Groups** and the rota get **All · EN · 华 · ID** filter buttons, remembered on this computer;
- a new service for a congregation starts with its languages, and a service template can belong to one so the services made from it do too.

A church with one congregation leaves the list empty and sees none of this. Deleting a congregation keeps its services, members and groups; they just lose the tag. It can't be deleted while accounts are limited to it (without it they would see the whole church: change them in Settings → User accounts first), nor once posted journals carry it: untick **Active** instead.

### Adding colleagues

**Settings → User accounts → Add user**. Every account belongs to a church member: choose them under **Member** (add them in [Members](/members) first if they aren't there). Only an **External guest** account is without one. The password you type is for the first sign-in only: the person then chooses their own before Canon opens (the list shows **New password due** until they have). The same goes when you **Reset password** for someone. The administrator who set Canon up may start without one; until they link their own account, a reminder sits above every page (**Link my account**, or **Remind me later** until the next sign-in).

Choose one role, or several:
- **Administrator**: everything, including settings, accounts and roles.
- **Pastor / Elder**: members with their details and notes, groups, meetings and services; sees the records and offerings.
- **Editor**: plans services and edits the registers, library, rota and records (as before 0.13).
- **Service planner**: services, templates, the library and the rota; members by name only.
- **Treasurer**: service records and offerings — enters, verifies and reopens cash counts — and the [Book-keeping](#bookkeeping) with [expense claims](#claims) (when switched on); reads the rest. Anyone may make a claim; claims are approved by named people, not by a role.
- **Secretary**: the registers — members, leaders and staff, groups, meetings and service records with their new visitors (not offerings).
- **Read-only**: can view and print; no money, no members' contact details or notes.
- **Librarian** and **Asset keeper**: the [Lending library](#lending-library) or the [Asset register](#asset-register) only (when the church has switched it on).
- **External guest (read-only)**: for someone outside the church, such as an auditor. It reads services, the library, service records and offerings, changes nothing and never sees members' contact details or notes. It is not linked to a member. You can let it read more (Roles → **Edit**), but never change anything.

**Several roles.** Someone who is both treasurer and librarian gets both: tick them when you add the account, or press **Change** beside its role later. The account may then do whatever any of its roles allows, and so may its AI assistant. An **External guest** can't have another role, and you can't take the Administrator role away from yourself. Canon points out combinations that let one person do what is safer done by two, such as keeping the books and adding members, but leaves the choice to you.

**Who approves claims.** While book-keeping is on, the list marks people who approve [expense claims](#claims) with **Approves claims** and their limits. A line under the list counts approvers who have no account. When you remove an approver's account, choose **Remove the account and stop approving**, or **Remove the account only**: they can then still approve on their phone.

An account whose role Canon doesn't know (for example after data was copied in from elsewhere) has **no access** until an administrator chooses a role for it: the person sees why, and Settings → User accounts marks the account.

**Settings → Roles & permissions** (administrators) shows what each role may do in each part of Canon: **No access**, **Read** or **Edit**, and whether it sees members' contact details and notes, fields marked sensitive, and may reopen verified cash counts. Rest the pointer on a role's **?** to read what it is for. **Edit** beside its name adjusts it (a ready-made role too, to fit your church; the Administrator always keeps everything). Its **⋯** menu has **Duplicate** (a new role starting from a copy of this one, e.g. "Secretary (no finance)"), **Archive** (a role no account has, not even as a second role: it is kept but no longer offered when you add an account or change its role; archived roles wait under **Archived roles**, where **Restore** brings one back) and, for your own roles that no account has, **Delete**. **New role** adds one from scratch, e.g. a worship leader who edits services and the library. Canon's ready-made roles can be archived but not deleted. Pages a role can't read are left out of the sidebar, and AI assistants acting for a person follow the same role. A role that doesn't see sensitive fields can't change them either: they aren't on its member form, so saving a member leaves them as they are.

**Signing in safely**:
- After five wrong passwords — or wrong two-step codes — in a row **from one place** (one network address), that place waits a minute before it can try that account again; each further wrong try makes the wait longer (2, 4, 8, then at most 15 minutes), and tries during a wait aren't counted. **Someone guessing at your account holds up only themselves**: you still sign in from home, the office or a new phone. Only when wrong passwords for one account come from many places at once (20 within an hour) does the whole account wait, up to 15 minutes: the list in **Settings → User accounts** shows **Locked**, and **Let in now** (or **Reset password**) ends the wait. **A browser you have signed in with before isn't held up** even then: your own computer and phone still sign you in with the right password. A new password forgets those browsers. The sign-in page says the same for a wrong password and a waiting account, so nobody can use it to find out which usernames exist. Eight wrong passwords or codes from one address within 15 minutes, at any accounts, and that address waits; signing in forgives only the wrong tries at your own account (a typo, then the right password).
- **A password an administrator chose** (a new account, or **Reset password**) works once: Canon then asks you to choose your own, and opens only after that. AI assistants can't be connected to the account until you have.
- **Changing your password, or turning two-step sign-in on or off, signs you out everywhere else** (other computers, your phone); you stay signed in where you made the change. When an administrator resets someone's password or two-step sign-in, that person is signed out everywhere and their AI assistants are disconnected (connect them again in the assistant). Changing your own password keeps the AI assistants you connected.
- **Two-step sign-in** (Settings → My profile → **Set up two-step sign-in**): scan the QR code with an authenticator app on your phone (Google or Microsoft Authenticator, 1Password …), enter its code **and your password**, and press **Turn on**. From then on Canon asks for the 6-digit code after your password. Each code works once: if Canon refuses a code you just used (for example to turn two-step sign-in on), wait for the next one. Keep the eight **recovery codes** shown once (four groups of four letters and numbers; type them with or without the dashes): each signs you in once if you lose your phone. **New recovery codes** (with your password) replaces all of them — when they run low, or if My profile says yours are of the older, shorter kind (codes made before 0.19.9 keep working until used).
- **You are told** when a recovery code signs in to your account, or an administrator resets your two-step sign-in: a notice above every page (with when and from which address) until you press **Got it**, and an e-mail to the address on your member record if the church has e-mail set up (Settings → E-mail). Turning two-step sign-in on or off and making new recovery codes are e-mailed too. If it wasn't you, change your password at once and tell an administrator.
- **Reset 2-step** (administrators, in the user list) turns it off for someone who lost their phone (they are told, as above). In Security & privacy, **Require it for administrators** or **Require it for everyone** makes those accounts use it: one without it sees only **Set it up** when it signs in, and Canon opens once it is done. AI assistants connected to such an account stop working until it is set up. To move two-step sign-in to a new phone, turn it off (with your password), then set it up again.

**Limited to** (churches with several congregations): an account limited to one congregation sees that congregation's services, meetings, records, members, groups and events, and the whole church's — not those of other congregations; what it creates belongs to its congregation, and its reports are about it. The same holds for AI assistants acting for it, and for people reached through something else (a group's members, the rota, a household): other congregations' people are left out, and they can't be added to its groups or rota. Moving something to another congregation needs an account for the whole church. A household whose members are all in other congregations is hidden from it too. In the lending library and the asset register, a loan or an item stays visible, but a borrower or custodian from another congregation shows as **another congregation**, without a name. In **Book-keeping → Claims** it sees its congregation's claims and the whole church's (a claim belongs to its claimant's congregation), and enters claims only for those members; the journals, the reports and the approvers stay the whole church's, because the books are one set. Administrators always see everything.
- **Meeting leaders**: link an account to the member it belongs to (the **Member** column). A member ticked **Leads** in a group, or chosen as a meeting's **Leader**, can then record those meetings with that account, even a read-only one: the headcount, new visitors with their contact details (for the follow-up), notes and the offering with its cash count and signing, the meeting's details and its next meeting. Nothing else changes for them: services, other meetings and the registers stay read-only, and deleting a meeting or reopening a verified count stays with editors and administrators.

| What | Admin | Editor | Viewer |
|---|---|---|---|
| See services, library, registers, groups, rota | ✓ | ✓ | ✓ |
| Members' phone, e-mail, address, notes, reasons for absence, birth year | ✓ | ✓ | — (names, households, groups and birthdays — day and month — only) |
| Plan services; edit library, members, leaders & staff, groups, rota, templates | ✓ | ✓ | — |
| Service records: attendance and notes | ✓ | ✓ | see only |
| Record the meetings they lead (linked to a member who leads them) | ✓ | ✓ | ✓ |
| Service records: offerings and visitors' contact details | ✓ | ✓ (until the cash count is verified) | — |
| Reopen a verified cash count | ✓ | — | — |
| Delete a service record entered by mistake | ✓ | — | — |
| Visitor form: switch it on for a service, review visitors' entries | ✓ | ✓ | — |
| Visitor form: switch it on for the church, its texts | ✓ | — | — |
| Reports: attendance, visitors, serving, songs and Scripture, membership | ✓ | ✓ | ✓ (visitors without contact details) |
| Reports: offerings, and the monthly summary for the treasurer | ✓ | ✓ | — |
| Import from Excel or CSV; export personal data | ✓ | ✓ | — |
| Send reminder e-mails | ✓ | ✓ | — |
| Church defaults (slide, bulletin and service templates) | ✓ | — | — |
| Settings: church, congregations, languages, users, offerings, e-mail, backups and restore, change log, AI / MCP | ✓ | — | — |
| Add or delete Bibles | ✓ | — | — |

An AI assistant always works as the person who connected it and never gets more than their role allows (see [AI assistants](#ai-assistants)).

## Every week

The sidebar groups the pages: **Planner** (services, meetings, the library and the three kinds of template), **Congregation** (groups, members, leaders & staff, serving teams), **Records** and **Administration**. Click a section's name to fold it away, and again to open it; Canon remembers this in your browser, and going to a page in a folded section opens it again.

**Light or dark**: the three small buttons beside the language buttons, at the bottom of the sidebar — as this computer is set (the screen icon, the starting choice), light (the sun) or dark (the moon). Canon remembers your choice in this browser; on another computer or phone, choose again. Printing is always light. Members' own pages (the lending library, **My claims**) and the bulletin link for the congregation have one such button at the top, which steps through the three.

When Canon asks before going ahead — deleting something, or closing a form you have typed in — it asks in a small window of its own: **Cancel** (or Escape) leaves everything as it was. Something that deletes or loses what you typed has a red button that says what it does (**Delete**, **Remove**, **Close without saving**). Escape closes only the window on top: a question over a form closes, the form stays.

The [Dashboard](/) is the home page: the next service and its status, open roster roles and clashes for the coming weeks (rest the pointer on a ⚠ or "open roles" badge, or tap it on a phone, to read which), upcoming birthdays, and quick links to the bulletin and slides. Its greeting follows the time of day and the church year (Advent, Christmas, Easter …), with its own on Sundays and the great feasts, and now and then a surprise — Shalom, Soli Deo gloria, Hallelujah (never in Lent). At the bottom, the library: the number of hymns and of liturgical texts, and the Bible versions installed for each language; each card opens that part of the Library. Each part shows only what your role may open: a librarian, for example, sees the lending library first and no members, services or songs. A role that can open nothing yet is told so.

The [Calendar](/calendar) shows services, meetings and the church's other events together: **Month**, **Week** or **List** (the next eight weeks; phones show a list), for a congregation (with the whole church's items) and a group. Click a service or meeting to open it. **New event** (editors) adds anything else on the church's calendar — a camp, a wedding, a working bee — with its dates (**Until** for several days), times, **Space** (one of the church's spaces, with a warning when it is already booked) or place, congregation and group; click an event to change or delete it. Items show their space.

**A week at a glance:**

```flow
[Planner] Plan the service: **＋ New service** from a template — hymns, readings, the sermon
[Planner] Roster and reminders: who serves, and an e-mail to them before Sunday
Print the bulletin | Project the slides | Share the run sheet with the team
[Sunday] The service is held
[Office] The service record: attendance, new visitors, the offering counted
[Counters] The cash count is signed and verified — its journal is drafted in the books
```

### 1. Plan Sunday's service

1. Go to [Services](/services) and press **＋ New service**.
2. Check the **Date** (next Sunday is filled in), add the **Sermon text** (e.g. Isaiah 6:1-8) and **Sermon title**. The **Preacher** comes from the rota (whoever leads the Sermon item).
3. Choose a **Template** (or **Blank service**) and press **New service**. The planner opens.
4. Under the service's details, choose the **Space** it is held in (once an administrator has added the church's spaces in Settings → Spaces). If the same space is booked at the same time — another service, a meeting or an event — a warning lists them; it doesn't stop you saving, since sharing a hall can be on purpose.

**The order of worship**

- Hover between two items and press the small **＋** (**Insert here**). Pick a kind (**Hymn**, **Scripture Reading**, **Liturgy**, **Prayer**…), then search, or choose **Add an empty slot to fill later**.
- Or use the library panel on the right (**Hymns & psalms**, **Creeds & liturgy**, **Scripture**, **Pictures**, **Elements**): click an entry to add it, or drag it into the order. A picture from **Pictures** becomes an item of its own that is only on the slides (not in the bulletin) — for example a poster after the announcements.
- Each hymn shows when it was **last sung** before this service's date (or **never sung**); it is highlighted when it was sung in the four weeks before, so you notice repetition.
- To reorder, drag the grip, or open an item and press **Move up** / **Move down**.
- A **Hymn ?** or **Reference ?** badge means a slot still needs filling.

**Editing an item** — click it. Changes save by themselves.

- **Hymn**: choose the song, tick the **Stanzas** to sing (the refrain prints automatically). If it is in several hymnals, **Hymnal** picks which number is shown.
- **Scripture**: type the **Reference** (`Romans 8:28-39`, `Ps 23`, `约 3:16`). **Bible version** can differ per language for this reading.
- **Liturgy**: choose the text. For a catechism, type the **Questions**, e.g. `1-3` or `Q4-6`; **Next block** moves on to the next questions.
- **Posture**: stand (众立) or sit (众坐) prints on the bulletin.
- **In bulletin**: **Template default**, **Full text**, **Title only** or **Hidden**. **On slides** includes or leaves out the item.
- **Slides** (next to **On slides**): **Content only** (the words, as usual), **Cover only** — one slide with the item's title and who leads it, e.g. just "Threefold Amen" instead of three amens — or **Cover, then content**, e.g. "Scripture Reading · Ruth Lee" before the passage. The PowerPoint and FreeShow files do the same.
- **Leader** names only people on this service's rota — nobody can be typed. With a **Role**, everyone on the rota for that role is ticked; untick some to print only those (e.g. one of two ushers). Without a role, tick anyone on the service's rota (nobody by default). Put people on the rota in **Team & roster** first. A name typed before 0.15.10 still prints while nobody from the rota is chosen; the planner shows it as **Typed earlier**, with **Remove**. A copied service starts without typed names. The service's **Preacher** is whoever leads the **Sermon** item (choose on that item); it can't be typed.
- **QR codes & notes on slides** adds a QR code or a short note to the item's slides.
- **Pictures on slides** shows pictures from **Library → Images**, each on a slide of its own after the item's slides (an item that is not on the slides shows only its pictures). Add several, put them in order with ‹ ›, or take one off with ×. They are in the PowerPoint and FreeShow downloads too, and are not printed.
- **Slide background** puts a picture behind this item's slides only (for example bread and cup for the Lord's Supper), instead of the slide template's background. Choose from **Library → Slide backgrounds** (type to search). The picture is faded with the template's background colour so the words stay readable, and it is used in the PowerPoint download too.

**Service details** — press **Edit…** above the order to change the date, time, languages (up to 3: more would not fit on a slide), **Bible versions**, **Liturgical season**, **Bulletin cover**, **Bulletin template**, **Slide theme** and a **Reference** — your own short code for the service, e.g. `EN-2026-12-25`. Press **Save** in that card. With two or three languages, **Main language** chooses the one that comes first on the slides, the bulletin and the other outputs; with two, **⇄ Swap** changes them round (English / Chinese to Chinese / English).

**References.** Services and all three kinds of template can carry a **Reference**: a short code you choose (letters, digits and - _ . without spaces, e.g. `EN-001` or `CN-10pmService`), unique within its kind. It shows as a small code badge and can be used instead of the name — by people, and by AI assistants: “create next Sunday’s service from template CN-10pmService”. Set it in the service details, in the service template editor, or with **Set reference…** in the **⋯** menu of a slide or bulletin template.

When the service is ready, switch **Draft** to **Final** at the top.

> **Tip:** in the **⋯** menu at the end of the **Outputs** bar, **Duplicate** copies a service to another date (optionally with the roster) and **Save as template** turns a good order into a template. **Delete this service** is there too.

### 2. Roster and reminders

Open the **Team & roster** tab.

1. Under each role, press **＋ Add** and choose a person (**Qualified for** lists the usual people first; people who are away are marked).
2. Click a name to change its status: **Scheduled → Confirmed → Declined**. **×** removes it.
3. Read the **Warnings** panel: unfilled roles, double bookings, people who are away.
4. Press **Send reminders**. Tick the **Recipients**, add a **Note** if needed, check the **Preview**, then **Send to N** → **Send now**.

> **Tip:** Nothing is ever e-mailed automatically, and sent e-mails cannot be recalled. Turn on the share link first if you want the order of service in the e-mail. E-mail must be set up in Settings → **E-mail**.

### 3. Print the bulletin

**This week's announcements** — open the planner's **Bulletin** tab (next to **Order of worship** and **Team & roster**). It lists the weekly sections of the service's bulletin template: **Announcements** first (家讯 / 报告事项), then any weekly text such as a **Pastor's note**. Type each one in every language you need; it saves by itself. **Numbered lines print as a list.** The **Announcements** item stays in the order of worship as a timed item, but its words now print in the announcements section. An older service whose announcements were typed in that item shows them pre-filled with **save to keep**. If the tab says **This template has no weekly sections**, add an **Announcements** or **Weekly text** section to the template's page layout.

1. In the planner's **Outputs** bar, press **Bulletin**.
2. Choose the **Template**, **Paper** (usually **A4 landscape, folded (A5 booklet)**), languages, layout and **Font size**.
3. Press **Print**.

> **Tip:** For booklets: **print double-sided, flip on short edge, then fold.** A folded booklet needs a multiple of 4 pages: a note such as "5 pages — 3 blank pages will be added to make a folded booklet (8 pages)" means blank pages go in before the back cover. If a warning says content is taller than a page, reduce the font size or print fewer words (change **In bulletin** on long items).

### 4. Project the slides

1. Press **Slides** in the **Outputs** bar. They open in a new tab; drag that tab to the projector screen and press **F** for full screen.
2. Press **Open presenter window** for your own screen: current and next slide, notes and a clock. Both windows must be in the same browser on the same computer.

| Key | Action |
|---|---|
| → / Space / Enter | Next slide |
| ← / Backspace | Previous slide |
| **B** | Black screen on/off |
| **W** | Clear text (background only) |
| **F** | Full screen |
| **O** | Overview of all slides |
| number + Enter | Jump to that slide |

**Files** → **PowerPoint** in the **Outputs** bar downloads the slides as a PowerPoint file, for a computer without Canon or to send to the AV team. It uses the service's slide template (colours, background picture, fonts, text size, lines per slide, footer and screen shape); **Custom CSS** is not carried over. Open it in PowerPoint and press **F5**. Each language's text uses the first of the template's fonts that a Windows PC has (else Georgia, SimSun or Microsoft JhengHei).

For a Mac, choose **Files** → **PowerPoint for Keynote (Mac)**: the same slides with fonts every Mac has (Songti, PingFang, Helvetica Neue …). Open it in Keynote (**File → Open**) and press **Play**; **File → Save As** keeps it as a Keynote file.

**Approve** (in the **Outputs** bar; anyone who may edit the service): keeps a copy of the bulletin and slides as they are now — the words, order, people, bulletin template and slide template — with the date and who approved it, and an optional note. The button then shows **Approved**, or **Changed since approved** once the service changes. **Approved versions** lists them; **Bulletin** or **Slides** next to one opens that version exactly as it was approved (a green line at the top says so), even after the service has changed. Pictures are referred to, not copied.

### 5. Share with the team

- **Run sheet**: a printable timed list with leaders and AV cues for the team. The **Slide** column gives each item's slide numbers, and the AV cue says where each part starts — e.g. "1 → 3 · 2 → 6 · 3 → 9 · Refrain → 5, 8, 11" for a hymn with its refrain after every stanza, and the QR code or note slide. The numbers are the ones in the slide footer, so the operator can type one and press Enter. They count the title slide as 1 and follow the service as it is now: print the sheet again after changes.
- **Sheet music**: the service's songs in order, with the stanzas sung and the sheet music kept with each song in the Library (see [Library](#library)) — to print, or to open on a tablet at the piano. Only the uploaded scans and PDFs: a melody in numbered notation has no chords or harmony to play from, so it goes on the slides and in the bulletin instead (see [Melodies in numbered notation](#melodies)). Songs without sheet music are listed so the musicians know to bring their own; a PDF opens on its own.
- **Share** (in the **Outputs** bar; it shows **On** while a link works) has two links:
  - **Share with team**: press **Enable link**, then **Copy** and send the link. It is read-only and has no contact details. Besides the order of service it shows what only the team needs: the service's **Notes** (at the top, as **Notes for the team**), each item's notes under the item, who is serving today and who serves at the next service. **Disable link** stops it; turning it on again makes a new link.
  - **Bulletin for the congregation**: one link per service for attendees to read the bulletin on their phones — the order of service, the words of the hymns and readings, and the announcements, with a language switch; no serving team, team notes or contact details. Tick **Print the QR code on the bulletin's back page** and / or **Show the QR code on the title slide (in a corner, while people arrive)** — the slide on screen before the service, in Canon's slides and the PowerPoint file (the FreeShow project gets it as its first show), or **Download QR code** to use it elsewhere. **Disable link** stops it.
  - Both links (and the visitor form, the e-mails to the team and the QR labels) use the church's **Public address** (Settings → Church). Without one they use this computer's address on the church network, never "localhost" or the computer's name, so they open only on the church's own network.
- **Files** → **PowerPoint**, **Word document** and **FreeShow project** download files for other programs.
- **On a phone or a narrow window**, the bulletin, run sheet, sheet music, visitor cards, cash declaration and labels are shown smaller so the whole page fits the screen. They always print at their real size.
- An AI assistant connected to Canon can also make **download links** for these files (they stop working after a day or so). Anyone with such a link can download that file without signing in, so send it only to the people who need it.
- **Email the team** opens your own e-mail program with the team in BCC.

## Meetings {#meetings}

[Meetings](/meetings) (under **Planner** in the sidebar) are fellowship meetings, cell groups, prayer meetings, Sunday school classes, committee meetings and one-off gatherings — a lighter kind of service with its own record.

### Plan a meeting

- **New meeting**: choose a group and a date. A group's new meeting copies its previous one (time, place, leader, whether an offering is taken); the first one takes the group's name. For a one-off meeting choose **No group** and give it a title.
- On the meeting's page: **Title**, **Date**, **Start time**, **Space** (one of the church's spaces; the next meeting keeps it, and a double booking shows a warning) or **Place** (anywhere else, e.g. a home), **Leader** (a member; type a name instead for someone outside the register), **Passage**, **Topic** and notes. **Next meeting** copies the meeting to another date (a week later unless you change it).

### Offering and visitor form

- **An offering is taken at this meeting**: on or off for each meeting (the next one copies it). With an offering, the record has the cash count, declaration and signing, as for a service; without one, it has headcount, new visitors and notes only, and the meeting stays out of the offerings reports.
- **Visitors can fill in a form on their phone**: the same visitor form as a service's (Settings → Visitor form must be on). Tick it and the meeting gets its own QR code and link, with **Print cards**; entries wait below until you **accept** them into the meeting's record. The meeting's leader can do this too.

### Record a meeting

**Record this meeting** opens its record. An order of service, bulletin and slides are optional (**Add an order of service**).

The group's leaders record its meetings with their own accounts, even read-only ones: an administrator links the account to its member (Settings → User accounts), and the group marks who **Leads** it (see [People](#people)). A meeting's own **Leader** can record it too.

### Recurring meetings

**Meeting pattern** (in **Edit group**): **Every week**, **Every two weeks** or **Once a month** (the first … fourth or last weekday), with the **Start time** and **Place**. **Create meetings ahead** makes the meetings for that many weeks each day (0 = only when you press **Create meetings ahead** in the group), each copying the one before, so the leader just opens tonight's meeting. A meeting can still be moved or deleted on its own, and it stays so: the group's page lists the dates under **Cancelled or moved, so not made from the pattern**, and **Restore** puts one back (it is made with the next meetings ahead).

## Library

Open [Library](/library).

### Hymns and hymnals

- **Hymns & songs**: search by title, words or number (`HP 123`). **New song**: title, author, tune, **Stanzas** (label `R` for a refrain), **Hymnal numbers**. Untick **Public domain** to add the copyright line and **CCLI song #**.
  - **A refrain sung after every stanza**: type it once, as a stanza labelled `R` (or `C` for a chorus), and tick **Refrain after each stanza**. On a service, tick only the numbered stanzas you sing: Canon puts the refrain after each. The slides show it in full every time; the bulletin prints it in full once, then "(Refrain)" after the later stanzas. On the slides, a stanza's number (or "Refrain") is in the top corner of every slide of that stanza, not only the first.
  - **Melody in numbered notation**: the tune in jianpu, typed as text and drawn as you type; see [Melodies in numbered notation](#melodies).
  - **Sheet music**: **Add pages** with scans or photos of the music (PNG, JPEG or WebP) or a PDF, up to 10 MB each; the arrows put the pages in order. A song with sheet music shows ♫ and the number of pages in the list. The musicians find it in the service planner under **Outputs → Sheet music**. It stays inside Canon (and in its backups): never on the share pages or the slides, and AI assistants read it only when an administrator shares it (Settings → AI / MCP). Keep only music the church may copy (public domain, or under its licence).
    - **From a phone**: shows a QR code. Scan it, take photos of the hymnal page by page (or choose files), and they become the song's next pages, with no sign-in. The link works for 24 hours.
    - **Upload sheet music** (above the list): many scans at once. Name each file by its hymnal number, e.g. `HP 178.jpg`, and `HP 178-2.jpg` for page 2 (a bare `178.jpg` uses the first hymnal with that number). Canon matches the files to the hymns. Check the list, change or skip any, choose whether to **replace** the pages a hymn already has, and upload.
- **Canon's library** (administrators, on the Hymns & songs and Liturgical texts tabs) adds Canon's public-domain hymns & psalms, liturgical texts, service templates and the Westminster Standards: the same choice as when Canon was set up. Each part says how much of it is already in your library. The Doxology, Gloria Patri, the Threefold Amen and The Lord Is in His Holy Temple come with their melody in numbered notation (see [Melodies in numbered notation](#melodies)); a church that has one of these songs already gets the melody once, only if the song has none, and a melody you cleared or typed yourself is left alone. The hymns have English words, credits, tune and metre; a few have a note that their usual tune or harmony is still in copyright, but the words are free to print and project. Add your own language's words to a hymn's stanzas, or delete what you don't use: a deleted item doesn't come back when Canon is updated. **Also add back the ones you deleted** brings it back.
- **Hymnals**: **New hymnal** with an **Abbreviation** (shown before numbers, e.g. HP 123). The first hymnal is the default for numbers.
- To load a hymnal's index (numbers and titles), use **Import…** on the hymnal. Songs not yet in the library are added as title-only songs tagged *needs-words*; words are never imported.

> **Tip:** Copyrighted hymn words may only be typed in under your church's licence.

### Melodies in numbered notation {#melodies}

In a song's editor, **Melody in numbered notation** keeps the tune in numbered notation (jianpu), the way many Chinese hymnals print it. Type it in the notation of [jpFun](https://github.com/madderscientist/jpFun), the engine Canon draws it with: the drawing beside it changes as you type, and **Save** keeps it with the song. **Start from an example** fills in the Doxology to copy from. The congregation sees it: the **slides** show each stanza's melody with its words under the notes (a long stanza spread over several slides shares out its lines of music). Words that are under the notes are not shown a second time below them: when the melody carries the stanza's words in every language on the slide, it takes the whole slide and is drawn larger; when it carries only some (English but not Chinese, say), the others stay below it. For this, name each line of words after its stanza (`L(1):`, `L(2):`); a plain `L:` counts only in a song with one stanza. The **bulletin** prints the melody under the song's title, and doesn't repeat the words that are under its notes: a language or a stanza that isn't there still prints below, and so do the song's credits and copyright notice. All the words print below when the melody has more words than notes, or can't be drawn; a stanza's do when only part of it is under the notes. To print the words below every melody as well, for those who don't read numbered notation, tick **Print the words below a melody as well** in the bulletin template. The song's **Author** and **Composer** stand at the upper right of the melody, beside the key and time signature; they print below the song when they are too long for that, or when the melody has no key or time signature at its start. The tune's name and the copyright notice always print below. The downloaded Word file does the same; the PowerPoint shows melodies as the slides do. A slide template's **Show melodies above the words** and a bulletin template's **Melodies under song titles** turn them off. **Outputs → Sheet music** stays the pianist's: the uploaded scans only. A song with a melody shows **♫ Melody** in the list. On a phone the drawing keeps a readable size: swipe it sideways. A melody can be up to 50,000 characters; near that, a count appears under the drawing, and **Save** waits until it is short enough.

```jianpu
@1(G4)
@meter(4, 4)
N: {
  1 - 1 7, | 6, 5, 1 2 | 3 - - - | @br()
  3 3 3 2 | 1 4 3 - | 2 - - - ||
}
L: Praise {} God, from whom all bless- ings flow; {} {} {} praise him, all crea- tures here be- {} low;
L: 赞{}美真神万福之根，{}{}{}世上万民都当颂{}扬，
```

- `@1(G4)` is the key (1 = G) and `@meter(4, 4)` the time signature. Canon draws them on a line of their own above the notes, like a hymnal's heading, so every line of notes starts at the same place; there is nothing to add for this, also for melodies typed before. A tempo written with them (`@tempo(90)`) stands there too. A change of key or time further on is drawn where it happens. On the slides, a stanza spread over several has them on its first slide.
- `N: { … }` holds the notes: `1` to `7` are the notes of the scale, `0` is a rest, and `-` holds the note for one more beat. A comma after a note puts it an octave lower (`7,`), an apostrophe an octave higher (`1'`). A `/` after a note halves it (`1/` is a quaver) and a `.` adds a dot (`1.`). Parentheses draw a slur or a tie over the notes inside: `(1 2)` for a syllable sung over two notes, `(5 - | 5)` for a note held over a bar line; write what belongs to a note inside them (`(1/ 2/)`). `|` is a bar line and `||` the double bar at the end. Each bar should fill the time signature: one that doesn't is listed under the drawing.
- `@br()` starts a new line. Keep the parentheses: without them it is ignored. Break the lines where the hymnal does, so the words have room. A melody with no `@br()` at all gets a new line every 4 bars from Canon (it says so under the drawing), so it is never one crushed line. Leave the parentheses empty: a number in them is the space above the next line, not a count of lines, so `@br(2)` runs the lines into each other (Canon points it out). For an empty line between two lines, write `@br() @br()`. A `@page()` among the notes starts a new page in the editor's drawing; on the slides and in the bulletin the melody is shown as one page, with a new line there.
- **Words for each stanza**: name a line after its stanza — `L(1):`, `L(2):`, `L(R):` for a refrain — and write one for each language (a line with Chinese characters is the Chinese one). A slide then shows only its own stanza's words under the notes, and the bulletin shows the stanzas being sung, numbered. A plain `L:` goes with every stanza (as in a one-verse response).
- Each `L:` line holds the words of one stanza or language, one syllable per note. Chinese is split into characters by itself; in English, split words with a hyphen and a space (`bless- ings`). A rest (`0`) and a held beat (`-`) each take a syllable too, like a note, and so does each note under a slur or a tie: write `{}` in the words where the rest or the held beat is (`L: Lord, {} have mer- cy`), or every word after it slips one place early. In the example above, `Praise {} God` leaves the `-` after the first note empty, and `flow; {} {} {}` the three after `3`; held beats at the very end need nothing. `{}` also leaves the second note of a slur or a tie empty: `(1 2) 3` with `L: Lord, {} have`. A word under a rest or a held beat is pointed out under the drawing. In the words, `*`, `_` and `^` style what follows (italic, underlined, raised): to print one, put a backslash before it (`\*`). Keep each `L:` on one line. A line with more words than notes is pointed out: the words left over are not shown.
- Typing on a Chinese keyboard is fine: in the notes, "，" is read as `,` (an octave lower), "’" as `'`, "－" and "—" as `-`, "｜" as `|` and full-width digits as digits (the words keep their own punctuation). Canon says when it did so, and saves the melody with the notation's characters.
- Whatever can't be drawn is listed under the drawing with its line and column. Canon explains the usual mistakes in its own words (point at one to see jpFun's original message); anything rarer is shown as jpFun says it, in Chinese.
- **Melodies typed before Canon 0.21.6** were written when a held beat took no syllable and `@br(2)` meant two lines down. Canon rewrote them when it was updated — a `{}` for each held beat, `@br() @br()` for `@br(2)` — so they are drawn as they were; an administrator sees each one in the Change log, changed by Canon. Type new melodies the way this page describes.
- **Melodies typed before Canon 0.25.1**: brackets then moved notes by an octave (`(5)` was a low 5), and parentheses are a slur now. Canon rewrote those melodies too, with a comma or an apostrophe on each note, so they look and sound as they did. A melody it couldn't rewrite safely is kept as typed and named in Canon's window or log.
- Far more than a hymn needs (a number in the thousands, or more than 400 bars) is refused with the reason, and a melody that takes more than a few seconds to draw is stopped, so the editor, the slides and the bulletin never freeze.
- The melody is not on the share pages or the attendees' bulletin link. AI assistants read and write melodies only when an administrator allows it (Settings → AI / MCP → Library → **Melodies**): then Claude can write a hymn's melody from its sheet music, check it, and save it after you agree. It goes into library files with the sheet music. Type in only music the church may copy (public domain, or under its licence).

### Liturgical texts and catechisms

- **New text**: choose the category (Call to worship, Confession, Creed, Catechism…). Responsive lines start with `L:` (leader), `C:` (congregation) or `A:` (all); a blank line starts a new paragraph or slide.
- **Use numbered parts** splits a long text into parts (e.g. questions). For a catechism, line 1 is `L: question`, line 2 `C: answer`.
- **Import Westminster Standards** (admins) adds the Shorter and Larger Catechisms and the Confession (English).

### Bibles

- Library → **Bible**: look up a **Reference** or **Search** words; **＋ Compare** shows up to 4 versions side by side.
- To add a licensed Bible: **Settings → Languages → ＋ Add a Bible**. Download the CSV template (`book, chapter, verse, text`), save from Excel as **CSV UTF-8**, tick the permission box, check the preview, then **Import**.
  - **Licence and allowed uses** (administrators): the lock button next to an installed version records its **Edition**, the **Licence** text and what it may be used for — **Printed** (bulletins, Word files), **Projected** (slides, presentation files, FreeShow) and **Online** (the public share page). A newly uploaded version is printed and projected but not put online until you tick **Online**; public-domain versions allow everything. Where a use isn't allowed, that output shows the passage's reference without the text, and the service planner warns above the order (**Bible licence**) so you can choose another version or paste licensed text. Uploading the version again keeps what you recorded.
  - **Indonesian**: Canon does not include an Indonesian Bible. The usual versions (Terjemahan Baru, and the older Terjemahan Lama) are held by Lembaga Alkitab Indonesia, so a church uploads the one it uses with the Bible Society's permission.

### Images

**Library → Images** keeps pictures for the slides: a poster for the announcements, a photo from the mission trip, a map. **Add pictures…** uploads one or several PNG, JPEG or WebP files (up to 10 MB each), each named after its file. Each picture is shown on a slide of its own (choose them in the planner: item → **Pictures on slides**, or the **Pictures** tab beside the order of service), either as the **Whole picture**, on the slide template's background, or to **Fill the slide**, its edges cut off to fit. Each card shows the size, with a warning when the picture would be enlarged on a widescreen projector (1920 × 1080), and how many items use it. **Rename**, **Replace** (every item showing it gets the new picture) or delete one; a deleted picture comes off the slides that showed it. These pictures are not the slide backgrounds (behind an item's words) or the QR codes & notes (small cards that also print on the bulletin).

### QR codes & notes

**Library → QR codes & notes** holds **New QR code**, **New picture** and **New note** blocks, used on the bulletin's back cover and on slides (e.g. the giving link or the Wi-Fi).

### Check the library

**Check library** (on the Hymns & songs, Liturgical texts and Bible tabs) lists songs and texts whose languages have drifted apart — a verse or part with words in one language but not the other, different numbers of lines or paragraphs, Leader / People lines in a different order — and possible duplicates (the same title twice, a hymnal number used twice), and Bible versions with fewer verses in a chapter (usually different numbering, sometimes a missing book). **Check** items probably need fixing; **Note** items may be fine. An AI assistant can work through the list with you (the **check_library** playbook).

### Slide backgrounds

**Library → Slide backgrounds** keeps full-screen pictures for the slides of one service item. **Add background…** uploads a PNG, JPEG or WebP (up to 10 MB); each shows its size, with a warning when it is smaller than the screen (use 1920 × 1080 for widescreen projectors, 1440 × 1080 for 4:3), and how many items use it. **Rename**, **Replace** (every item using it gets the new picture) or delete one; items that used a deleted background go back to the template's.

## Templates

Canon has three kinds of template: a **service template** is an order of worship to start a service from, a **bulletin template** decides what the printed bulletin includes and how it looks, and a **slide template** how the slides look. All three are under **Planner** in the sidebar.

### Service templates {#service-templates}

[Service templates](/templates) are reusable orders of worship: the items in order, with their minutes, roles and postures. Hymn and reading slots are left empty, to fill each week.

1. Press **New template** — or, in a service you are happy with, open **⋯** in the **Outputs** bar and choose **Save as template**. A saved service keeps its items, its slide and bulletin templates and its congregation.
2. Give it a **Template name** (each language) and a **Description**, set the **Start time**, and add the items with **Add item**: a hymn, a reading, liturgy, the sermon and so on, each with its minutes and **Role** (who leads it). For a catechism or other text in numbered parts, **Questions** (or **Parts**) chooses which ones, e.g. `1-4`; for a hymn, **Stanzas** chooses some of its stanzas (empty = all). Services made from the template start with them.
3. Choose its **Slide template** and **Bulletin template** if they differ from the church default: services made from it start with these (each service can still choose others), so an evening Chinese service template brings its own bulletin and slides.
4. **Use template** makes a new service from it. **New service** on the Services page offers the same list.

The card's **⋯** menu has **Set as church default** (administrators: the template **New service** starts from; it shows a **Church default** badge) and **Archive** (it moves to **Archived templates** at the bottom of the page). The rules for archiving and deleting are the same for all three kinds of template — see below.

### The template galleries

Bulletin templates and slide templates both open on a gallery. Each card has a main button (**Edit** for your own templates, **Preview** for built-in ones) and a **⋯** menu:

- **Set as church default** (administrators): services use this template unless they choose another.
- **Make a copy to customise** / **Duplicate**: built-in templates come with Canon and can't be changed or deleted, so copy one and change the copy.
- **Archive** leaves a template out of the lists in the service planner (services already using it keep it). Archived templates are under **Archived templates** at the bottom of the page; **Restore** brings one back. The church default can't be archived; making an archived template the church default restores it.
- **Export to a file** saves the template as one file (with its background picture, or the QR codes and pictures its pages print), to copy to another computer or share with another church. **Import a template file…** at the top of the page adds it as a new template; QR codes and notes it needs are added to the Library unless one of the same name is already there.
- **Delete** (administrators): only archived templates can be deleted, and never Canon's built-in ones (they can only be archived). Archive first, then delete from **Archived templates**. Services using a deleted slide or bulletin template go back to the church default; services made from a deleted service template keep their order of service.

The editor shows the settings in numbered steps that fold open, with a large live preview beside them. Changes appear in the preview straight away; **Save changes** in the bar at the bottom keeps them, **Discard** drops them. Point at a **?** for a short explanation, or press **How this works** to come back here.

### Bulletin templates {#bulletin-templates}

[Bulletin templates](/bulletin-templates) decide what the printed bulletin includes. The **Live preview** shows every page of a sample service.

1. **Paper and languages**: paper (usually A4 landscape, folded into an A5 booklet), font size, all languages or the main one only, side by side or one after the other.
2. **What to print** for each kind of item: all the words, the first verse only, or the title / reference only.
3. **Cover and order of service**: cover style, banner colours, list or table, hymn numbers, posture, melodies (and whether their words also print below them), leaders and times.
4. **Page layout**: the list of sections in print order: **Cover page or banner**, **Order of service**, **Full words** (creeds, catechism and hymns gathered after the order), **Announcements**, **Weekly text**, **Fixed text**, **Serving today**, **Serving next week**, a bold **Note**, **QR codes, pictures and notes**, a **Sermon notes page** and **Copyright notices and church contact**. **Sermon notes** can be **A page of its own**, **The rest of the page, under the section before it** (e.g. ruled lines under the announcements, for members' own notes) or **Only on a spare page of a folded booklet**. Drag a section (or use ↑ ↓) to reorder it; **Add section ▾** and **Add page break** add more.
   - Each section can **Start a new page**, be **Kept together** on one page, or go **On the back cover**, which always prints on the last page (a folded booklet puts its blank pages before it).
   - A **Fixed text** (a welcome, the church's vision, giving details) is the same every week and is typed in the template. A **Weekly text** (a pastor's note, prayer requests) and the **Announcements** are typed per service in the planner's **Bulletin** tab.

### Slide templates {#slide-templates}

[Slide templates](/slide-templates) decide how the slides look on the projector and in the **PowerPoint** download. The preview shows a title slide, hymn words, a reading and responsive liturgy; click one to see it large.

1. **Colours and background**: dark or light starting point, the four colours, a background picture and how much to fade it.
2. **Fonts and text size**: first tick the **Languages on this template**; then each language has its **font** (only fonts installed on the projector computer work; languages of one script, e.g. English and Malay, share it) and its **size** against the others — at the same point size Chinese looks smaller than English, so e.g. 115% evens them out (long texts still shrink to fit; the PowerPoint download uses the same sizes). Then the overall text size, line spacing and alignment.
3. **How much on each slide**: **Lines per slide** (default: 2 lines per language when two or more languages show, 3 for one language; in readings, creeds and prayers a line is one sentence; a sentence can span several lines of a creed or prayer, and keeps its line breaks on the slide). **Same text size on every slide** keeps the size steady through the whole service.
4. **Screen shape and footer**: **Widescreen 16:9** (most projectors and TVs) or **Standard 4:3** (older, squarer projectors); scripture reference, church name and slide number in the footer; the posture cue; the **QR code on the title slide** (the bulletin link's): which corner and how big — **Small**, **Medium** or **Large** (the PowerPoint download places it the same way); and **A closing slide after the last item** with its **Closing message** in each language ("Thank you for worshipping with us" unless you change it) and the church name. For a different message one week, add an item at the end of that service instead.
5. **Custom CSS (advanced)** is optional and does not carry over to the PowerPoint download.

> **Tip:** FreeShow sets its screen shape in its own output settings, so the FreeShow project ignores the template's screen shape.

## People {#people}

- [Groups](/groups): committees, fellowships, cell groups, ministries and **Serving teams**. **Add group**, then **Add members** with a **Role in group** and term dates. To keep history, set an end date or untick **Active** instead of deleting.
  - Every serving team is also a **Serving team** group: its members are the team roster, with roles (a **Leader** role makes a team leader) and term dates like any group. Teams are added, renamed and deleted in **Serving teams**, where their rota roles are; renaming in either place renames both.
  - **Leads**: tick it for the people who lead a group (a **Leader**, **Chair** or **Teacher** role ticks it when they are added). Leaders can record the group's meetings — see [Meetings](#meetings).
  - A **Sunday school class** is a group too: its teachers lead it, its pupils are its members, and **Ages** gives the pupils' age range.
- [Members](/members): **Add person** with names, **Chinese name**, **Honorific title** (弟兄, 姐妹, Bro., Sis., Rev.…), contact, status, baptism and membership dates, household, and the church's own fields under **More details** (see below). The **Household** list shows who is in each household, so two of the same name can be told apart; **New household…** at its foot makes one for a family new to the church. **New family** (next to **Add person**, and on the Households tab) adds a whole family in one form: a row for each person — names, Chinese name, place in the household, gender, birthday, status — and the household's name (it follows the first person's surname), address and home phone; contact details, baptism and the rest are added afterwards on each person. A dialog with something typed in asks before Escape, a click outside or ✕ closes it; **Cancel** closes it straight away. **Birthdays** lists the coming birthdays. A yes / no or choice field can filter the list (**All members** ▾). Read-only accounts see names, households, groups and birthdays (day and month), but not contact details, notes, ages or sensitive fields. The list shows 100 people at a time (**Previous page** / **Next page**); the search, the status chips (with how many of each) and the field filter look through everyone.
  - **A member's personal data (PDPA)** — administrators, on the member's page: **Personal data** downloads everything Canon holds about them (details, household, groups, teams, serving, time away, staff record, account, e-mails sent, who viewed the record, changes, and where their name is typed on services) as a file to give them. **Erase…** erases it when they ask: type their name to confirm. Their name, contact details, dates, notes and church fields are cleared for good; qualifications, team places, time away, staff records and future duties are removed; their account is unlinked; and the change log (with its archives) forgets them. If another member has the same name, entries that only quote the name stay as they are, so that the other member's history isn't changed. Past rotas and group histories keep an anonymous "(erased)" so counts stay right. Names typed on services and offering records (preacher, counters, signatures) are kept as church records. Backups keep their copies until they are removed. Their **expense claims**: every claim they submitted stays for the auditors — number, amounts, receipts, approvals, payment, when it was signed — with a masked name (Alan Tan becomes `AXXX TXX`), without their drawn signature and where they were repaid, and it says when the data was erased; one never submitted is deleted; one still waiting must be decided or withdrawn first, and an approved one paid, with its payment posted. They stop being a claims approver, but claims they decided keep who decided them, with that signature, and posted journals can't be changed, so they keep the full name. A receipt may show their name too, and the scan of a claim signed on paper shows the signature and often where to repay: look at the files on their claims.
- [Leaders & staff](/coworkers) (called Co-workers before 0.24.2): who holds which position — pastors, elders, deacons, staff and lay leaders, now and in the past. **Add leader or staff**, choose the person, **Position** and **Category**. **Add to committee…** tags them with their committees. **Employment** says whether the position is **Full-time**, **Part-time** or **Unpaid**.
- [Serving teams](/volunteers) (called Volunteers before 0.24.2): who serves at the services — readers, ushers, musicians, sound and so on. The same person can be here and in Leaders & staff.
  - **Teams & roles**: **Add team**, **Add role** with **Needed per service** and **Qualified people**. Someone qualified for a role joins that team's roster (its Serving team group) automatically.
  - **Rota**: pick a period, press **Auto-fill** to fill empty slots fairly, click names to change status, **Print**.
  - **Unavailability**: **Add unavailability** for people who are away; auto-fill skips them.

## Importing from Excel

Most lists have **Download template**, **Export (Excel)** and **Import…**.

1. Press **Download template** (an Excel file) and fill it in.
2. Save it as it is (.xlsx). CSV files work too.
3. Press **Import…** and choose the file. Nothing is saved yet: the preview shows what is **new**, **to update**, **unchanged** and **with problems**.
4. Press **Import N rows**, or **Import valid rows and skip errors**.

> **Tip:** Importing the same file twice is safe: existing records are matched and updated, not duplicated.

**Exports are Excel files.** Every list, report and log downloads as an .xlsx file. Above the table is a title block:
- the church and what the file is;
- the period and the filters chosen;
- when it was exported, and by whom (with their role);
- a note when the file holds members' or visitors' personal data.

The headings are frozen, with filters. An exported list imports back as it is, title block and all. CSV is kept only where another program reads the file: the journals for accounting software, and Bible texts.

Exports and imports follow the account's access, like the screens: an account limited to one congregation exports, previews and updates only its congregation's people (and the whole church's), and a role that doesn't see sensitive member fields gets no column for them — a column for one in a file it imports is ignored, so the stored values stay.

## Service records {#service-records}

[Service records](/records) (under **Records** in the sidebar) keeps what happened at each service held: attendance, new visitors, notes for the team and the offerings. The list shows the last 8 weeks, 6 months or 12 months (and a congregation, if your church has several), with the average attendance, the number of new visitors and the offering total. Click a service to open its record. **Services** / **Meetings** switches between services and the meetings of groups (see [Meetings](/meetings)), so a cell group's headcount never lowers a Sunday's average; a meeting without an offering shows **No offering**.

- **Attendance**: **People present** (adults and children), **of whom children**, and **Online** if you stream.
- **New visitors**: name, contact, **How they came**, **Follow-up by**, **Follow-up** (New, Contacted, Came back, Joined the church) and notes. Visitors' details are personal data: record only what the church needs to follow up.
- **Notes for the team**: what went well, what to fix, prayer needs.
- **Offerings**: one line per fund and method (cash, cheque, bank transfer, PayNow, card), with totals per method. Administrators set the currency and the funds in **Settings → Offerings**. A role that may read offerings but not change them sees them here read-only; the leader of a meeting records their own meeting's (as in the list of records and for AI assistants).
- **Another currency**: when a gift comes in another currency (say a USD note in an SGD church), set that line's **Currency** (pick **Other…** to type any three-letter code, e.g. THB). Each currency is totalled on its own and never converted: the list and the totals show the church's currency, with the others listed underneath (“+ USD 20.00”).
- **Cash count**: the number of each note and coin; Canon adds them up and shows any difference from the cash lines. Cash in another currency gets its own count under **Cash in USD** (or just a **Counted total** for currencies Canon has no notes and coins for), and an optional **Value once exchanged** in the church's currency for the treasurer (not added to the totals). Every currency's count must match its cash lines.
- **Signing the count**: administrators choose in **Settings → Offerings** how counters sign, and the **Minimum counters** (2 by default; more may always count and sign):
  - **On paper** (the default): enter at least the minimum number of **Counted by** names and the **Date counted** (pick it from the calendar; left empty, the service date is used), print the declaration for them to sign — their names and the date are already filled in — then **Mark as counted and verified**.
  - **On screen**: once every count matches, each counter types their name and signs on the record with a finger, pen or mouse (**Sign the count**). Any number may sign. When everyone has signed — at least the minimum — press **Finish – all counters have signed**: that verifies the count. The signatures belong to that exact cash: if an administrator reopens the count, or the cash changes before finishing, the signatures are removed and the counters sign again.
  - **Counters approve from their own accounts** (with **On screen**): instead of drawing, each counter signs in to Canon on their own account and presses **Approve from my account**. Signatures drawn on one device passed round can't show that different people counted; approvals from different accounts can, so with this setting only they count towards the minimum. The record and the declaration show how each counter signed.

  After verification the cash is locked for everyone: cash lines, the notes and coins counted, the counters and the date. Offerings by other methods can still be added — for example a bank transfer that arrives later. To correct the cash, an administrator presses **Reopen cash count**, changes it, and the count is verified (or signed) again. Attendance, visitors and notes can still be updated.
- **Deleting**: a service that has a record cannot be deleted, so its attendance and offerings are never lost by accident. If a record was entered by mistake, an administrator can **Delete record** on the record page (a verified count must be reopened first); the change log keeps a copy, offerings in full.
- **Print cash-count declaration** prints an A4 page with the count (each currency separately), the totals by method, a short declaration, and the counters' signatures — drawn on screen, or blank name, signature and date lines to sign on paper. Churches that sign on screen can still print blank lines as a fallback before anyone has signed.

Read-only users see attendance and notes only, without offerings or visitors' contact details. What visitors told the church (contact details, prayer requests, notes) goes with **seeing members' details** in the role, and the offerings with **Offerings** — each on its own: the Secretary records visitors without seeing the money, and a treasurer sees the money without the visitors' details (saving a record never changes visitors it can't see in full). Every change is in **Settings → Change log** (an administrator's **History** button on the record shows just that service).

## Visitor form {#visitor-form}

Visitors can tell you they came by filling in a short form on their phone: **name**, **phone or e-mail** (optional), **Which describes you best?** (optional — e.g. interested in the Christian faith, a believer not yet baptised, a baptised Christian, visiting or travelling, looking for a church home), **How did you hear about us?** (optional — choices such as a friend invited me, walked past, social media, or **Other** with their own words), **I would like someone to contact me**, and — if the church offers it — a **prayer request** (optional). A box to agree to the church keeping their details must be ticked when they leave contact details or a prayer request.

1. An administrator switches it on in **Settings → Visitor form**, and can change the **Welcome text**, the **Consent text**, the answers offered for **Which describes you best?** (remove them all to leave the question out) and **How did you hear about us?**, whether to offer the prayer request box, and until how many days after the service entries are accepted (from the day before the service). Chosen answers are kept in the church's first language, so the New visitors report counts the same answer together; staff typing **How they came** on a record get the same answers as suggestions.
2. On a service, the **Visitor form** tab switches the form on for that service. Choose where its QR code appears: **Print the QR code on the bulletin's back page**, **Show the QR code on a slide after the Announcements**, or **Print cards** (eight to an A4 page for the welcome desk or the pews) — any or all.
3. Entries do not go straight into the records: they wait under **Visitor cards to review** (on the service's Visitor form tab and on its service record; the records list shows how many wait). **Accept** adds the visitor to the service's **New visitors** (marked "via visitor form", with any prayer request); **Discard** deletes spam or duplicates.

```flow
[Administrator] Switches the form on (Settings → Visitor form)
[Editor] Switches it on for a service: the QR code on the bulletin, on a slide, or on cards
[Visitor] Scans the code and fills in the form on their phone
It waits under **Visitor cards to review**
**Accept**: added to the service's New visitors | **Discard**: deleted
```

The form is a public page: anyone with the service's link or QR code can open it without signing in, so phones need to reach Canon — set the **Public address** in Settings → Church. Without one, the link uses this computer's address on the church network, so it works only there (if the computer has no network address, the tab warns you that phones can't open it). The page shows only the church name and the service's title and date, has no scripts, and refuses entries that come too fast, too often from one place, or outside the open days. Contact details, prayer requests and how visitors describe themselves are personal data (PDPA): read-only users never see them, and AI assistants only when **Visitors** is set to **With contact details** in Settings → AI / MCP; the New visitors report shows only how many chose each answer (**Who they are**, for editors and administrators). One place — for example the church's Wi-Fi, where all phones share one internet address — can send up to 40 entries in 10 minutes.

## Reports {#reports}

[Reports](/reports) (under **Records** in the sidebar) sums up a period: choose **Last 3 / 6 / 12 months**, **This year**, **Last year** or **Choose dates…**, and a congregation if your church has several. Reports are about services unless you choose **Meetings** (and a group, or **All groups**); serving and membership are always about services and people. **Print** prints the report on the screen; the **Excel** button on each table downloads it, with the period and filters in its title block.

- **Attendance**: the average, the same period last year (with the change in %), the highest service, children and online, a chart of each service with a four-week average (dashed), and averages per month and congregation.
- **Offerings** (editors and administrators): totals by fund and month and by payment method, in the church's currency; other currencies listed separately and never converted; cash counts still waiting to be verified, with how many days they have waited. **Monthly summary for the treasurer** opens one printable A4 page for a month: totals by fund and method, each service with its cash count, other currencies, and lines to sign.
- **New visitors**: how many came, and how many were contacted, came back and joined the church (set on each service record under **Follow-up**), how they came, and per month. These count entries on service records: someone entered at two services counts twice, as Canon does not link visitors across services. Read-only users see names only.
- **Serving**: how often each person served (and declined), team members who were not rostered, and **Roles that are hard to fill** — short of people at some services, or with too few qualified people.
- **Songs**: how often each song was sung, with its copyright and CCLI number (export the list for your licence report), and songs not sung in the period.
- **Scripture**: every book and chapter of the Bible as a grid of small squares — blue where a chapter was read in a service, gold where it was preached on, half and half for both, darker when more often. Click a square to see when. Choose one or more **Years** (they need not follow each other, e.g. 2023 and 2025) instead of the period, and tick **Only books with readings or sermons** for a shorter list. The totals show how much of the Bible, and of each Testament, the church has read or preached; useful for planning a series on books not yet covered.
- **Membership**: members and regulars, by status, age, gender and congregation, and who joined or was baptised in the period.
- **Spaces**: how much each of the church's spaces was used in the period (services, meetings, events, hours), every **double booking** (the same space at overlapping times; a service lasts for the minutes of its order of service, a meeting or a service without items an hour, an event without times all day), and everything booked in the **coming 4 weeks**, whatever period is chosen.

## Lending library {#lending-library}

The [Lending library](/lending) is for the church's books, DVDs and curricula lent to members. It is separate from the **Library** of songs, liturgy and Bibles. It is an optional part of Canon: an administrator switches it on in **Settings → Modules**, and it appears under **Resources** in the sidebar. The ready-made **Librarian** role can do everything here without seeing the member register; borrowers are chosen by name only.

**Catalogue**
- **New book**: type or scan the **ISBN** (the barcode number on the back) and press **Look up**. Canon fills in the title, author, publisher, year and cover from Open Library, or else Google Books; only the ISBN is sent. Without internet, or for a book without an ISBN, type the details. Choose the **Kind** (book, DVD, curriculum), **Category**, **Language** and **Shelf**, and how many **Copies** the library has.
- After **Save**, a new book opens again with its copies, ready for **Print labels**.
- **Many labels at once:** **Print labels** on the **Catalogue** tab prints a label for every copy of the books listed there, so search or filter first. To print only some, tick them: ticks stay while you search again, and **Clear ticks** removes them. Lost and withdrawn copies are left out.
- **Only the new ones:** tick **Label not printed** and press **Print labels**. When the labels have come out well, press **Mark as printed** on the print page (it needs the right to edit), and they leave that list. A copy whose number changes comes back to it. Canon doesn't know about labels printed before 0.24.2: to start afresh, press **Print labels** for the books that have theirs, then **Mark as printed** without printing.
- Each copy gets a number (**B0001**, **B0002** …). **Print labels** (in a book, for all its copies) prints QR labels on **A4 sticker sheets** (24, 21 or 65 to a sheet; **Start at label** uses a part-used sheet) or on a **label printer** (62 × 29 mm). The label shows the QR code, the number, the title and the shelf. **Borders for cutting** (ticked at first) prints a thin line round each label, for plain paper you cut yourself; untick it for sticker sheets that are cut already. For plain paper the 21-label sheet is the better one: the 24 labels reach the edge of the paper, where most printers can't print the outer line. Print at 100%. The QR code opens the copy in Canon at the office computer's network address, on a phone on the church network.
- A copy can be marked **Lost** or **Withdrawn**; one that was never lent can be deleted.
- **Import…** brings in a whole list (one row per title, with how many copies); **Export (Excel)** gives the catalogue back.

**Lend & return**: type the copy's number (or scan its QR label with a scanner) and press **Find**.
- **Available**: choose the **Borrower** (type part of a name; members only), check **Due back** (the loan period from **Loan rules**) and press **Lend**.
- **On loan**: **Take back**, or **Renew** for another loan period (up to the renewals allowed).
- **Returned by the borrower** (they said so on their phone): **Check in** once it is on the shelf; it can't be renewed.
- Scanning a label with a phone's camera opens the same card.
- **A member who has a Canon account** and scans a label while signed in borrows it as themselves — **Borrow it** (with their name), **I'm bringing it back** — without an e-mailed code, when self-service is on (the account must be linked to their member record). Someone who may lend also sees the desk's card above, to lend the copy to someone else, under **For me** their own.

**On loan** lists what is out, overdue first (**Overdue** and **Returned** show those). A member with something on loan can't be deleted or have their personal data erased until it is back.

**Loan rules**: the **Loan period**, **Renewals allowed**, and when to remind. **Send reminders by e-mail each day** e-mails borrowers who have an e-mail address, in their language: a "due soon" e-mail once, the set number of days before the due date, and an "overdue" e-mail once a week. It uses the church's e-mail account (Settings → E-mail). **Send now** on the On loan tab sends today's reminders straight away.

**Self-service** (Loan rules): members borrow, renew and say they've returned books on their own phones, without a Canon account.
- **Borrowing**: they scan a book's QR label, press **Borrow it** and sign in with a 6-digit code e-mailed to their address on the member register (pasting it from the e-mail is fine, spaces and all). The code works once, for 10 minutes; the sign-in lasts about two hours on that phone. An address that isn't on the register, or is shared by several people, gets no code; the page doesn't say which.
- **Renewing**: from **My loans** on the same page (it says how many renewals are left), or with the **Renew online** link in each reminder e-mail. Opening the link changes nothing; the button on the page renews.
- **Returning**: **I'm bringing it back** (on the book's page, or beside the loan in **My loans**) marks the loan "returned, waiting for the librarian". It shows under **On loan → To check in** (and on the dashboard), and the librarian presses **Check in** when the book is on the shelf. Reminders stop meanwhile.
- **The checks**: self-service can only be switched on when every check passes: **E-mail works** (a test e-mail succeeded in Settings → E-mail since the e-mail settings last changed), **A public https address that reaches this Canon** (Settings → Church; Canon calls itself through it to make sure) and **The lending library is on and its rules are saved**. If a check fails later (e-mail stops working, the address stops answering), self-service pauses by itself: phones are asked to see the librarian, and it resumes when the check passes again. **Check again** checks now.
- After switching it on, print the labels again: new labels carry the public address, so they work away from church Wi-Fi. The Security & privacy checklist shows that self-service is on, and how many sign-in codes were sent this week.

## Asset register {#asset-register}

The [Asset register](/equipment) is for the church's equipment and property. It is an optional part of Canon (**Settings → Modules**), under **Resources** in the sidebar. The ready-made **Asset keeper** role looks after it.

- **New item**: the **Name**, a **Number** (empty = the next free one, **E0001** …), **Category**, **Make and model**, **Serial number**, **Place**, who it's **Looked after by** (a member, chosen by name), **Condition** and **Status** (in use, in storage, out of service). Under **Purchase**: when it was **Bought**, the **Price**, **Supplier** and **Warranty until**.
- **Photos and receipts**: add photos (PNG, JPEG, WebP) and PDF receipts or warranties, up to 10 MB each. They are kept in Canon's database, so backups include them.
- **Maintenance**: **Every (months)** and **Next maintenance**. **Record** in the **Maintenance log** what was done, when, by whom and at what cost; with a regular interval, the next date moves on by that many months. **Maintenance due** in the list shows what is due in the next two weeks or overdue, and the dashboard counts it.
- **Print labels** prints QR labels for the items in the list, or only the ones you tick, the same way as for books; **Label not printed** and **Mark as printed** work the same too. The QR code opens the item: what it is, where it belongs and who looks after it.
- **Import…** brings in an existing inventory (one row per item); **Export (Excel)** gives the register back.

## Book-keeping {#bookkeeping}

[Book-keeping](/bookkeeping) is the church's double-entry books. It is an optional part of Canon (**Settings → Modules**), under **Finance** in the sidebar. The **Treasurer** keeps the books. **Pastor / Elder** and the **External guest** (an auditor) can read them. Editors, planners, secretaries and read-only accounts don't see them, unless you change their role.

The books work on a **cash basis**: money is recorded when it comes in or goes out. A journal can still record what is owed (an accrual) when you need it. Amounts are in the church's currency (Settings → Offerings). Every line of a journal belongs to a **fund**. A line can also carry a **project**, a **ministry** and, in churches with several, a **congregation**.

**Starting the books**
- **Start the books**: choose the day the books begin (usually the first day of a financial year) and the month the financial year ends. Ticked, Canon starts you with a church **chart of accounts** and four funds: General (unrestricted), Missions (designated), Building and Benevolence (restricted). Rename, add or retire them under **Accounts and funds**.
- **Opening balances**: enter what the church had and owed on the start date: bank and cash balances, deposits, anything owed. Then enter how that stood between the funds. **Put the rest in General fund** fills in the difference. **Save and post** records it as one journal. To correct it later, reverse it and enter it again.

**Journals**
- **New journal**: a date, a narration and the lines. Each line has an account, a fund, a debit or a credit, and optionally a project, ministry and note.
- **Save draft** keeps a draft to finish later. **Save and post** checks it first:
  - debits must equal credits;
  - the date must not be before the books start, nor in a closed period;
  - its accounts and funds must be in use.
- **A posted journal is never changed.** It gets a number (e.g. 2026-0042). A mistake is corrected with **Reverse…**:
  - Canon drafts a reversing journal, with every line the other way round, on the date you choose. The posted journal stays as it is.
  - Check the draft (you can change its date and narration) and post it. Only then are the two linked, and they cancel out. Deleting the draft changes nothing.
  - Then enter the journal again correctly, if needed.
  - An AI assistant with Book-keeping shared can draft a reversal too, by the journal's number; you post it.
- **Drafts** come from you, from verified offerings, from the bank screen and from AI assistants (marked **AI draft**). Tick several and **Post … selected** posts them together; any with a problem stay drafts.
- **Export (Excel)** gives every posted line in a period. **CSV** gives the same for accounting software that imports a manual journal file. **Settings → Export data** has the journals, the chart of accounts and the funds too, and in its zip.
- **Import…** brings journals in from an Excel or CSV file: **Download the template**, one row per line, the rows of a journal sharing its reference in the **Journal** column; accounts and funds by their code, projects and ministries by code or name. Another Canon's journal export imports too. All dates in one file are read the same way: day first, unless a date in it shows that the month comes first. An amount with one dot before exactly three digits (`50.375`, `1.234`) could mean two things, so Canon says the row is unclear rather than guess: write `50.38` or `1234.00`.
  - The preview shows each journal and what stops it.
  - Journals with an unknown account or fund, or a date that can't be read, are left out.
  - Unbalanced ones come in but can't be posted until they are fixed.
  - Everything comes in as **drafts**: nothing is posted until you post it.
- **History** on a journal shows every change to it, before and after posting: who changed what, and each line's account, fund and amount before → after.
  - Drafts can be changed until they are posted, but nothing goes unrecorded.
  - For an offering journal, the History also shows the cash count's changes (amounts, counts, verifying and reopening) and any earlier drafts for that service that were withdrawn.

**Offerings into the books**

```flow
[Counters] Count the offering on the service record and sign — on paper or on screen
[Canon] The verified count drafts its journal: cash and cheques to Offerings not yet banked, PayNow and transfers to the bank
[Treasurer] **Post the offering drafts**
[Treasurer] Banks the cash, then imports the bank statement
[Treasurer] Matches the deposit (and each other line) to the books, and reconciles with the statement's closing balance
```

- When a cash count is **verified** (Service records), Canon drafts its journal. Each payment method goes to its account: cash and cheques to **Offerings not yet banked**, PayNow and transfers to the bank. Each fund's offerings go to its income account.
- Reopening the count withdraws the draft. A corrected count drafts only the difference from what was already posted.
- PayNow or transfer lines added to a record after its count is verified are drafted too (just the new amount).
- On the service record, under the cash count, **In the books** says whether its journal is a draft waiting to be posted or posted (with its number). Click it to open the journal.
- **Offerings into the books → Change** sets which account each payment method uses, and which fund and income account each offering fund uses.
- **Post the offering drafts** posts the week's offering drafts together. **Draft what's missing** drafts offerings verified before the books started.
- Foreign cash is booked at its **Value once exchanged**. The original amount is kept on the line.

**Bank**
- **Import a statement**: export the statement from the bank's website as CSV or Excel and choose the file.
  - Canon finds the row with the column names and guesses the columns (date, description, one amount column or money out / money in) and the date format. Check them; they are remembered for that bank account.
  - Lines already imported are skipped. Statements may overlap: a line is the same transaction only with the same bank reference, when the file has references; otherwise look-alike lines (same date, amount and description) are counted, so a genuine second gift of the same amount is still imported.
  - Enter the statement's opening and closing balances to reconcile.
- Each statement line is **matched** to what the books have:
  - **Match the obvious ones** matches lines with exactly one entry for the same amount on the same day;
  - a suggestion (the same amount within a week) matches with one click;
  - **matching in a group**, when the totals agree:
    - several statement lines against one book entry, e.g. two PayNow gifts of 25 and 35 against the service's one offering line of 60;
    - or one statement line against several entries, e.g. one cash deposit covering two services' offerings.
    - Canon suggests groups it finds (up to four lines within a week). Or tick the lines and **Match the … ticked together…**, then tick the book entries.
    - **Unmatch** on any line of a group takes the whole group apart.
  - **Enter** books what the books don't have yet (a bank charge, interest, a direct debit) against the account and fund you choose, and matches it;
  - **Offering…** (money in): a PayNow or transfer gift you first see on the statement. Choose the service (Canon lists those in the two weeks before, nearest first), the offering fund and the method.
    - Canon adds it to that service's offerings, so the service record and Reports → Offerings have it too. This works after the cash count is verified: only the cash is locked.
    - **Add, post and match** posts the entry and matches the line in one step. If the service's cash count isn't verified yet, the entry is drafted when it is.
    - Gifts that belong to no service (a monthly standing order, a donation) use **Enter** instead.
  - **Ignore** sets a line aside.
  - A line with a draft already made for it (by **Enter → Save draft**, or by an AI assistant) shows **Draft waiting**. Posting that draft matches the line.
  - Every match, unmatch and ignore is recorded in the change log.
- The **reconciliation** at the top: the balance in the books, less what isn't on a statement yet, should equal the statement's closing balance. A **Difference** of 0.00 means the books and the bank agree. **Mark reconciled** when they do.
  - It counts what the bank had cleared by the statement's last day: a cheque matched on next month's statement still counts as not presented in this month's reconciliation, so a month already reconciled stays as it was.
  - A matched line is unmatched before it is matched to something else.
  - Amounts with a decimal comma (`1.234,50`, `12,50`) are read as they are meant. One that could mean two things (`1.234`) is read by the statement's other amounts (`1.500.000` says that dots separate thousands). If they don't settle it, its line is left out, and the message after the import names its row and the amount, for you to correct in the file.
  - A statement whose lines were added to services' offerings can't be deleted (imported again, the same gifts could be added twice).

**Reports**: from posted journals only. Each one can be **Print**ed (with the church's name and the period) or downloaded as Excel, with the period and filters in its title block.
- **Income and expenditure**: for a period, by fund, optionally for one fund, project or ministry.
- **Balance sheet**: what the church has and owes on a date, and each fund's balance.
- **Fund movements**: each fund's opening balance, income, expenditure, transfers and closing balance.
- **Trial balance**: every account's balance on a date.
- **By project**, **By ministry**, **By congregation**: income, spending and the net for each.
- **Account ledger**: every entry on one account with its running balance. Click an entry to open its journal.
- No year-end closing journal is needed: each year's surplus stays in its fund.

**Closing a period**: once a month or year is checked and the bank reconciled, **Close** the books up to its last day. Nothing on or before that date can then be posted. Drafts dated in the period must be posted, redated or deleted first. Administrators can **Reopen**.

**Accounts and funds**:
- **Chart of accounts**: code, name and type (assets, liabilities, funds, income, expenses), and **What it is for**: bank account, cash, offerings not yet banked, foreign cash, fund balances, transfers between funds, or anything else.
- **Funds**: unrestricted, designated (set aside by the church), restricted (given for a purpose) or endowment.
- **Projects** and **Ministries**: tags for lines.
- Something already used in a journal can be renamed or retired, not deleted.
- **Import…** (chart of accounts, funds): **Download the current list**, change it or add rows in Excel, and choose the file. Rows are matched by code: a new code is added, a known one updated. The preview shows each change first. Nothing is deleted, and an account already used keeps its type.

**AI assistants** with Book-keeping shared (Settings → AI / MCP, off by default) can read the books and reports, and can **draft** journals, e.g. from receipts you paste. They can never post, reverse or change a posted journal. A person reviews every draft and posts it in Canon.
- They also see the **bank statements** you imported and the lines still to match. Ask "draft the bank charges and interest on the October statement": the drafts wait on those lines (**Draft waiting**) and match them when posted.
- Importing statements and matching lines stay with you.

**Dashboard**: for those who read the books, a **Book-keeping** card shows the drafts waiting to be posted (how many are offerings), the bank lines still to match, and claims waiting for approval or payment.

### Expense claims {#claims}

Anyone can claim back what they spent for the church, with **several receipts in one claim**: on their phone, or from **My claims** in the sidebar (under **Finance**).

```flow
[Claimant] Lists what they spent, a photo of each receipt, where to repay them — and signs | [Office] Or enters a paper claim, with the receipts and the signed form
[Approver] Checks each receipt against its line
**Approves** (signs; two approvers above the set amount) | **Sends it back**: the claimant changes it and signs again | **Rejects**, with a reason
[Canon] Drafts the expense: Dr expense / Cr Claims to repay
[Treasurer] Repays the claimant (e.g. PayNow), then **Pay…**: Canon drafts Dr Claims to repay / Cr bank
[Treasurer] Posts both in Journals; the bank line is matched on the statement
```


**Making a claim**
1. **New claim**: what it is for and, if it belongs to one, the ministry.
2. One line for each receipt: what it was for, the date on the receipt, the amount and the shop. **Add a photo of the receipt** opens the phone's camera; PDFs work too. **Another receipt** adds a line. A line can have several photos (a long receipt in parts, or a receipt with its invoice). The office can also attach a document that belongs to no line, such as the signed paper form.
3. **Where to repay you**, e.g. a PayNow number or a bank account. Only the claimant and the treasurer see it. When the office typed it in rather than the claimant (a paper claim, or a change made for them), approvers are told so on the claim — not the details — and should check with the claimant, or on the form they signed, that the money goes to them.
4. Canon lists what is still missing. When nothing is, **sign** in the box with one finger (a second finger doesn't draw) and **Sign and submit**. The signature carries your name from your member record. The claim gets its number (e.g. C2026-0001), and the approvers who may decide it get an e-mail.

A claim being prepared can be changed or deleted. A submitted claim can be withdrawn until it is approved.

**Who signs in, and how**
- Someone signed in to Canon is signed in on **My claims** as their own member record. Their account must be linked to it (Settings → User accounts).
- Others open the claims link on their phone and sign in with a code e-mailed to the address on their member record, as for the lending library. The treasurer switches this on under **Approvers and settings → Signing in on a phone**. It needs working e-mail and a public https address.
- **Link for members** gives the link and a QR code to share or put on the notice board.

**Approving**
- Approvers are **people, not a role**: anyone on the member list, with or without a Canon account. Add them under **Book-keeping → Claims → Approvers and settings**.
  - An approver can be limited to some ministries and up to an amount.
  - **Two approvers above** an amount means larger claims need two different people. Leave it empty for one.
  - An approval counts for the claim as it was submitted. When a claim is sent back and submitted again, or the office moves a waiting claim to another ministry or project, the approvals start again.
  - An approver signs in with the e-mail address on their member record, so only an administrator or someone who may change the books can change that address.
- An approver opens the claim from the e-mail or **My claims**, checks each receipt against its line, and then:
  - **Approves** by signing;
  - **Sends it back** with a reason: the claimant changes it and signs again;
  - or **Rejects** it with a reason.
- **Nobody approves or pays their own claim.** When the person who pays a claim also approved it, Canon allows it but marks the claim **Approver paid**.

**The office (Book-keeping → Claims)**
- **Waiting for approval or payment** lists every claim (an account limited to one congregation: its congregation's and the whole church's). Click one to see its receipts, signature and approvals. The receipts open one at a time in a viewer inside the claim — each labelled with its line (**Line 1 · Snacks**), or **Not on a line** for a document such as the signed paper form — with **‹ ›** or the thumbnails to move between them, **Actual size** to read small print (scroll within the frame) and **Open in a new tab**. A PDF opens in a new tab. Where to repay shows **typed in by the office** when the office entered it.
- **How each line is booked**: the expense account, fund, ministry and project for each line. A line left alone goes to the default expense account (account 5990 unless you choose another). Changing this doesn't change what the claimant signed.
- **Enter a paper claim** types in a claim handed in on paper for a member. Attach the receipts and the signed form, then **Signed on paper: submit**.
- **Into the books:**
  - **When a claim is approved**, Canon drafts its expense: Dr each line's expense account / Cr **2100 Claims to repay**. The balance sheet then shows what is owed to claimants.
  - **Paying it:** repay the claimant (e.g. by PayNow), then **Pay…** with the date, the account it was paid from and the reference. Canon drafts (or, with **Record and post**, posts) Dr Claims to repay / Cr the bank. The bank line on the statement is then suggested for it.
    - The expense comes first: **Record and post** works once the claim's expense is posted. If the expense draft is missing (the claim was approved before the books started, or the draft was deleted), paying drafts it again.
    - Deleting a claim's payment draft makes it **Approved** again, to pay later.
  - A member can have up to 20 claims being prepared at once.
  - As for every journal, the treasurer posts both in **Journals**.

**AI assistants and claims**: send Claude photos of your receipts and ask it to make a claim.
- Claude reads the shop, date and amounts, and drafts the claim with one line per receipt.
- It replies with the claim's link: open it on your phone, attach the receipt photos, check the lines, say where to repay you and sign.
- Claude can't attach the photos itself, submit, approve or pay.
- This works for anyone whose role may change something in Canon and whose AI connection has Book-keeping set to **Read & write**; they need no access to the books. People draft their own claims only. Those who keep the books may draft for another member; that member sees the draft only after someone who keeps the books has opened it in **Claims** and pressed **Checked: show it to them**. The dashboard and the Claims list show how many are waiting to be checked.

**AI assistants and members' e-mail addresses:** an assistant can enter an address for a new member (one that no other member has), but can't add or change one for a member already in Canon, because sign-in codes are sent to it. Change it on the member's page.

## Settings

Open [Settings](/settings). Administrators see its sections listed down the left in four groups (**My account**, **Church**, **People and access**, **Canon**); on a phone, choose a section from the list at the top.

- **My profile** (everyone; for administrators it is the first section): display name, interface language, **Change password**.
- **Church**, **Languages**, **User accounts**, **Roles & permissions**: see [Getting started](#getting-started).
- **Spaces** (administrators): the church's halls, rooms and other places — a **Name** in each language, the **Capacity** and **Notes** (e.g. projector, piano). Services, meetings and calendar events can each be in one. The ⋯ menu edits, archives (it stays on its bookings but isn't offered for new ones) or deletes a space nothing was ever booked in.
- **Export data** (administrators): one click for each part of Canon — every list as an Excel file (it imports back with **Import…**), with the ones holding personal data marked — and **Download everything (zip)** with all of them and the library file. This is not a backup: services, records and accounts are only in a backup.
  - **Library file**: the hymnals, songs with their words, hymnal numbers, **sheet music** and melodies in numbered notation, liturgical texts, **QR codes & notes**, slide backgrounds and images (tick what to include; **Bibles you uploaded** only if their licence allows sharing) in one `.canonlib` file. **Import a library file…** on another Canon — another church, or a new computer — shows what it would add, then adds only what that Canon doesn't have: songs and texts match by key or title, hymnals by abbreviation. Existing songs only gain hymnal numbers, sheet music and a melody they lack. Uploaded Bibles are added only when you confirm the church may use them.
  - **The library, section by section**: the same kind of file for one section at a time — **Hymns** one hymnal at a time (words, numbers and sheet music), **Songs in no hymnal**, **Liturgical texts**, each **Bible** you uploaded, **QR codes & notes**, **Slide backgrounds** and **Images**. Administrators also find an **Export** button on each Library tab (on Hymns & songs, a list of the hymnals) and **Import a library file…** beside it.
- **Modules** (administrators; also offered when Canon is first set up): turn off the parts your church doesn't use — **Meetings and calendar**, **Serving teams and rota**, **Visitor form** — or on the ones it wants: the **Lending library**, the **Asset register** and **Book-keeping** start switched off. A part that is off is hidden for everyone (the sidebar, the planner's tabs, settings and reports), refused by the server, and AI assistants don't see it. Nothing is deleted: turning it on again brings everything back.
- **Member fields** (administrators): your own fields on the member register — **Text**, **Date**, **Yes / no** or **Choice from a list** (with its choices), each with a label in the church's languages, e.g. "Cell group leader?", "Joined via", "Dietary needs". Tick **Sensitive** to hide a field from read-only accounts and AI assistants (unless personal data is shared). They show on each member's page under **More details**, filter the members list, and are columns in the members CSV (`custom_…`). Removing a field hides it and keeps its values: it is listed under **Removed fields**, where **Restore** (then **Save**) brings it back with them. A new field never takes a removed field's place, even with the same name. A field that members have values in keeps its type (Canon says how many members have one): add a new field instead.
- **Offerings** (administrators): the church's currency, the funds offerings go to, **Signing the count** (on paper or on screen) and the **Minimum counters** — see [Service records](#service-records).
- **E-mail**: choose the **Provider** (Gmail, Microsoft 365, AgentMail or other), fill in the details and **Save**, then **Send test**. Gmail needs an app password. **AgentMail** needs no SMTP server: in the AgentMail console make an inbox and an API key, then enter the **API key** and the **Inbox address** (e.g. church@agentmail.to). E-mails go out under the inbox's display name, which you set in AgentMail. Like the SMTP password, the API key is never shown again once saved.
- **Security & privacy** (administrators): **Encryption** first — whether the church's data is encrypted, how its keys open on this computer, and the recovery key's ID and date. **Make a new recovery key…** (your password is asked again) shows a new one once; the old one then no longer opens the database, but keep it for the backups made before (each backup names the recovery key that opens it). Then a **Security checklist** in plain words — database encryption (Canon's own data, which it knows for certain) and disk encryption (the whole drive, a separate matter: press **Done** once BitLocker, FileVault or the NAS's encrypted volume is on; Canon cannot see it, so an AI assistant can only say whether you confirmed it), automatic backups and their age, where backups are kept, backup encryption, the public address, how many administrators, two-step sign-in, whether every account belongs to a church member (or an external guest), accounts not used for six months, whether AI assistants receive members' or visitors' contact details, the visitor form, the lending library's self-service (when on) and how long logs are kept — each with what to do. **Daily housekeeping** appears, as a warning, when a part of the daily tidy failed — above all when visitors' contact details could not be erased on time — until it works again. Below it, **Who viewed member records**: every time someone opened a member's page, an AI assistant read a member, or the members list was exported (the same person and page within 10 minutes count once), with filters, **Export (Excel)** and the change log's **Keep** period. **Keeping and archiving**: **Erase visitors' contact details after** (default 24 months — phone or e-mail, prayer request, how they described themselves and notes go; names, how they came and follow-up stay, so reports still count) and **Archive records older than** (default 5 years) for service records with their offerings, and **Archive logs older than** (**Same as records** unless you choose fewer or more years) for the change log, AI activity and record views. **Check what can be archived** shows which whole years qualify; **Archive now** moves those years' service records (with offerings) and log entries into one read-only file per year in `data/archives` — the services themselves stay. Canon makes a backup first; if it can't, nothing is archived. Archived years can be **Open**ed (service records and change log, read-only) or **Download**ed, and every backup carries them too (an encrypted Canon's backup has them inside the one file).
  - **Archiving never overwrites a record.** If a restored backup brings back a record that is also in an archive, archiving goes ahead only when the two are exactly the same. Otherwise it stops and leaves the live record as it is; bring the archived one back and compare them.
  - **An archived record is read-only.** Its service shows **Archived** on Service records. Nobody can start a new record for it, delete the service or move it to another date. To correct an archived record, open its year and press **Bring back**: the record returns to Service records (logged), and the next archiving files it again.
  - **Erasing visitors' details covers every copy Canon keeps:** the service records, the archive files and the change log, including entries for services that were deleted since. Archiving erases first, so expired details never reach an archive. Backups keep their copies until they are removed (Settings → Backups → keep the newest); a restored backup is erased again straight away.
  - **The change log's Keep period still applies:** if it is shorter than the archive age, log entries are removed before they are old enough to archive, and Canon says so here. Keep the change log longer if the archives should hold the history too.
  - **Reports cover the live records only:** when a period includes archived years, the Reports page says which.
- **Sample data** (administrators): **Add sample church** fills Canon with a fictional church to try it with — about 40 people in households (husband, wife and children), each with an English name and a Chinese name of their own (not a translation) and a birthday; cell groups by area (East, West, North and young adults), four committees, two fellowships and a Sunday school; and people on every serving team. Ticked, **Also put them on the rota…** fills the empty places of the next service and of a copy of it a week later, so the bulletin's **Serving next week** and the team's share page have names. Ticked, **Also what the church does…** fills every part of Canon that is switched on (Settings → Modules), so you can see them working together: the last eight Sundays and the next two, made from Canon's service templates (Canon's library is added first if it isn't there), with rotas and service records — attendance, visitors and offerings counted and verified; cell-group and Sunday school meetings with their records; events on the calendar, and spaces (when the church has none); library books with loans (two overdue); the asset register with custodians and maintenance; and, when the books haven't been started, the books themselves — opening balances, the offerings posted, the cash banked, the monthly bills, a bank statement matched (one line left to match), and expense claims being prepared, waiting, sent back, approved and paid. Each sample person's notes say so. **Remove sample data** takes out exactly what was added — the people with their places in groups, teams and rotas, their households and groups, the services and meetings with their records, events, spaces, books, assets, journals, the bank statement and claims — and nothing anyone typed (a group someone real has joined stays). When the sample started the books and nothing real is in them, they go back to not started.
  - Sample data that has gained real records stays, and Canon lists it: a sample service whose record someone changed, or with real journals; a sample journal reversed by a real one or matched on a real bank statement; a space something real is booked in; and a sample person linked to an account or with real loans or claims.
  - A posted journal can never be deleted — only the sample's own, when the sample is removed.
  - Only rows still marked as the sample's are removed, so a real member can never be removed in their place.
- **Change log** (administrators): every change made in Canon, by an AI agent or by an import — who, when, how, and each field's old → new value. Filter by what (members, services, songs…), who, how, added / changed / deleted, dates or words, and page through older entries. **Export (Excel)** downloads every entry matching the filters (up to 20,000) for Excel. **Keep** sets how many months are kept (older entries are deleted once a day). Passwords are never recorded, nor anything named as a secret (tokens, keys), also inside a value. What Canon does by itself — the daily tidy (erasing visitors' details, meetings made ahead), automatic backups, an update — shows as by **Canon**. Excel exports of the change log and the AI activity say they hold personal data. A member's **History** button shows the changes to that person.
- **AI / MCP**: see below.

## AI assistants

Canon can connect to Claude (claude.ai) so you can ask, for example, "plan next Sunday's service on Romans 8" or "who is still missing from the rota?".

### Connecting Claude

1. Claude needs a public **https** address for Canon, usually through a tunnel set up by your IT helper.
2. **Settings → AI / MCP**: turn on **Enable MCP server** (it takes effect at once; turning it off asks first, since every connected assistant loses access), and check that the **Public address** shows the church's https address (it is set in Settings → Church: paste it there, press **Check**, then **Save**).
3. Set each module under **Module access** to **Off**, **Read only** or **Read & write**, and press **Save AI access** in the bar that stays at the bottom of the window while there are unsaved changes (the module levels are saved together, so you can review them first). **Service records** (attendance, visitors' names and follow-up, notes) and, inside it, **Offerings (contributions)** are off until you switch them on; offerings can only ever be read — Claude never changes money, signs or verifies a count, and read-only accounts never see offerings.
   Two personal-data switches sit inside their modules (and are off while the module is off):
   - **Members register → Contact details & birthdays** (**Off** or **Shared**): members' phone numbers, e-mail and home addresses, birth dates, notes and reasons for absence, and leaders', staff's and households' contact details. Off by default.
   - **Library → Sheet music** (**Off** or **Shared**, off by default): Claude can list a service's songs with their sheet music and read the scanned pages (for example "which hymn on Sunday goes highest?"). The pages then become copies at the AI provider: share them only if the church may copy the music. A PDF is sent as a picture of each page. If Claude says that a page's words are missing, the PDF doesn't contain its fonts: add a scan or photo of that page instead. With the Library at **Read & write**, Claude can add a file you give it in the conversation to a hymn ("add this scan to HP 178"), or put it in the place of a wrong scan: it asks you first, because the old file is then deleted. This suits small files, one at a time; a large one is sent in parts, and Canon keeps it only when all of it has arrived unchanged. Claude can also give you an upload link for a hymn ("add sheet music for HP 178"): open it on your phone and add the pages. An assistant that can run a script on the computer where the files are (Claude Code, for example) can also send the files to such links itself, a whole hymnal at a time, and then check each file arrived exactly as it was sent. A link only ever adds pages to its own song, for up to 72 hours and 30 pages.
   - **Library → Melodies** (**Off**, **Public-domain songs** or **All songs (our licence)**, off by default): Claude can read songs' melodies in numbered notation and write one, for example from a hymn's sheet music ("write the melody of HP 178"). It checks the notation before saving, asks you first, and replaces a melody someone typed only when you agree. Choose **All songs** only if the church's licence lets it copy or arrange the music (check its terms); melodies Claude reads become copies at the AI provider.
   - **Service records → Visitors**: **Off** (attendance numbers only; Claude cannot record visitors), **Names & follow-up** (names, how they came and follow-up; with Read & write Claude may add visitors and update follow-up, without contact details) or **With contact details** (also phone or e-mail and prayer requests — only with visitors' consent to share them with the AI provider). Churches that shared personal data before 0.15.1 start at **With contact details**, others at **Names & follow-up**.
4. In claude.ai: **Settings → Connectors → Add custom connector**, paste the **Connector URL**, leave the client ID blank, sign in to Canon and approve. The page shows what this connection will reach: each module at the level your role allows (a read-only account is never offered **Read & edit**), nothing switched off in Settings → Modules, and contact details only if your role sees them.

Claude also gets ready-made playbooks (plan a service, suggest hymns, check the rota, proofread a service, plan a catechism series, bring in an existing bulletin or slide deck, write a monthly report for the leaders…). For the last one, share your current bulletin (PDF, Word or a photo) or PowerPoint with Claude: it matches the hymns and liturgy with the Library, builds the service for you to check, and makes a matching template for you to look at (or, without access to templates, lists the settings to choose in the template editors).

Claude looks at your past services first: the same Sunday last year, the same season, earlier sermons on the same book, when each hymn was last sung and which catechism question you reached. It follows your church's usual order, hymns and rota, avoids hymns sung in the last few weeks, and tells you which past services it based a plan on.

### What Claude can and can't see

- It sees only the modules you allow, and acts as the person who approved it. A viewer's connection is always read only.
- Member contact details and birthdays stay hidden unless **Contact details & birthdays** is **Shared** under the Members register (and the Members register is on); visitors' contact details only with **Visitors → With contact details**. A connection approved by a read-only account never gets contact details, whatever the switches say — it sees visitors' names at most.
- It cannot send e-mail or delete people. It asks before changing things.
- With **Templates** at **Read & write**, Claude can make slide and bulletin templates: ask, for example, "make a slide template like ours with a dark blue background and two lines per language". It gives you a link to look at the result before any service uses it. It only changes templates it made itself: never Canon's own, yours, the church default, or one that a coming service or a service template uses. Background pictures, custom CSS, archiving, deleting and **Set as church default** stay with you.
- Some AI apps, such as the Claude app and Claude Code, also take Canon's own instructions (its **skill**) over the connection, always the ones for your version of Canon; there is nothing to install or update. In Claude Code, type `/mcp` and choose Canon: **View skills** shows it. If Claude doesn't use it by itself, ask it to "load the Canon skill first". You can also ask "which version of Canon is this?" (from 0.25.2). For other apps, your IT helper can install it by hand.
- A part of Canon switched off in **Settings → Modules** is gone for Claude too: its tools, the playbooks that need it, and (for Serving teams and rota) who serves on each service. Without contact details shared, Claude searches members by name only and can't change contact details it can't see; membership statistics are numbers, not names; and an answer too large for it (years of attendance, every meeting) is refused with what to narrow.
- **Book-keeping** (off by default): Claude reads the books, the reports and the imported bank statements, and can **draft** journals for the treasurer to post — also for a statement line the books lack. With **Read & write** it still only drafts: it can never post, reverse or change a posted journal, import a statement or match lines.
- **Administration** (off by default; only for a connection approved by an administrator): **Read only** lets Claude read the security checklist, backups, accounts (never passwords), the change log, who viewed member records and a settings overview — ask "anything I should fix this week?" or "who changed Sunday's order?". **Read & write** adds two actions: back up now, and run the checks (public address, backup folder, e-mail). Accounts, roles and settings are only ever changed in Canon. The change log shows old and new values only when members' contact details are shared.
- **Connected agents** lists connections (**Revoke** to cut one off; resetting an account's password or two-step sign-in in User accounts cuts off all of that account's); **Activity log** shows every action, newest first, with filters (module, user, client, tool, OK or errors, dates, words in the arguments), pages, **Export (Excel)** (every entry matching the filters) and its own **Keep** period. The log keeps which fields each action used, with the values only of ids, dates, numbers and kinds: names, contact details, notes and other text show as **…** (from 0.19.11, for every module).
- **An assistant stops working while its account must choose a new password, or must set up two-step sign-in** that the church requires: on every call and when it renews its connection, not only when it connects. Once the person has done it in Canon, connect the assistant again if it asks.
- A connection belongs to this Canon's address: the same Canon reached by another address (or a token from before 0.19.11 that named none) asks the assistant to renew it, which it does by itself. Applications that register with Canon but never connect anyone are forgotten after 30 days.

## Backups and moving to Docker

- **Back up**: [Settings → Backups](/settings?tab=backups). Press **Back up now**, or turn on **Automatic backups** (daily or weekly; older ones are removed). Set the **Backup folder** to a USB drive or a synced folder (OneDrive, Dropbox) on an account the church controls, and press **Check** — or let Canon send each backup to the church's Google Drive itself: see [Backups to Google Drive](#google-drive), or to an S3 bucket: see [Backups to a storage bucket](#backup-storage). Backups are full copies with personal data — keep them where only the office can open them.
- **Encryption**: backups are always encrypted (`.db.enc`), with a key of their own — not the database's. On this computer they restore by themselves. On another computer (a new office PC, Docker on a server), or for a backup made before the recovery key was replaced, Canon asks for the **recovery key** with the ID it names when you restore.
- **One file holds everything** (since 0.19.3): each backup of an encrypted Canon contains the database **and every archived year**, so that one file — on a USB drive, in Google Drive or in a storage bucket — brings back all the church's data. Restoring it puts its archived years back as well; the archived years Canon had before are set aside in `data/pre-restore/`, not deleted. A backup that was damaged or cut short on the way is refused, and nothing changes.
- **A Canon from before 0.19.0** isn't encrypted until an administrator presses **Encrypt now…** in the red banner (or in Settings → Security & privacy → Encryption) and enters their password. Canon makes a backup, encrypts the database, shows the recovery key once, then encrypts the plain copies it holds — backups, the copies kept before upgrades and the archived years — and removes the plain originals. That last part goes on in the background while you work, and Settings → Security & privacy → Encryption shows how many are left. Database files it didn't make (a copy you saved yourself) are listed and left as they are. Copies it couldn't encrypt then (a drive unplugged) stay listed in Settings → Security & privacy → Encryption: **Encrypt them now** when the drive is back. Deleted files can stay readable on the disk until they're overwritten, so keep disk encryption (BitLocker) on too.
- **Canon locked**: if Canon starts under another Windows account, or the data is moved to a new computer, its keys can't open by themselves. Canon then shows one page, **Canon is locked**, on the computer it runs on (other computers are told to go there): type the recovery key and Canon starts as usual — and opens by itself from then on.
- **Before 0.19.0, backups were encrypted with a backup password** (Settings → Backups, while the database isn't encrypted): those still restore with their password.
- **Backup password (a Canon not encrypted yet)**: on the Backups tab, set a **backup password** (at least 10 characters) and press **Encrypt backups**. From then on every backup, and the archive copies made with it, is encrypted (`.db.enc`), so a lost USB drive or a shared cloud folder doesn't expose members' data. This computer remembers the key: automatic backups need no one, and its own backups restore without the password. On another computer, or for a backup made before you changed the password, Canon asks for the password when you restore. Keep the password with the church's records: without it, an encrypted backup can't be opened by anyone. **Stop encrypting** makes new backups plain copies again. If this computer's key file goes missing or is damaged while encryption is on, backups stop and the tab says so — they are never made unencrypted instead: set the backup password again, or press **Stop encrypting**.
- **Storage** (top of the Backups tab): how big the database is, what uses the space (Bible texts, pictures, records, logs…), the backups folder, the free space on the drive and how fast Canon grows (measured from one reading a day), with a warning well before space runs out.
- **When backups fail**: if an automatic backup, or sending it to Google Drive or the backup storage, fails, administrators see a red banner on every page saying since when and why, with **Open Backups**; after the second failure in a row Canon also e-mails the administrators whose member record has an address (when e-mail is set up). Canon keeps trying by itself, and the banner goes when it works again. If Google has ended Canon's access, connect again in Settings → Backups, or press **Stop using Google Drive** there.
- **Restore**: press **Restore** next to a saved backup, or **Restore from a file…** to use a backup file from this computer (a USB drive, another Canon). Canon first saves a copy of the current data, so a restore can be undone by restoring that copy; changes made since the backup are lost. Everyone else is signed out, you may need to sign in again, and AI assistants have to be connected again. If the backup can't be used, nothing changes. If Canon will not start at all, the page also lists the steps to restore by hand.
- **Updating from inside Canon** (administrators; Windows PC or Mac): **About Canon** (bottom of the sidebar) has an **Updates** card. Canon asks GitHub once a day whether there is a newer version (**Check once a day**; **Check now** asks at once; nothing about the church is sent), and the sidebar shows **Canon … is available** when there is. **Update now…** makes a backup, gets the new version and restarts Canon: it is unavailable for a minute or two while it installs what it needs and rebuilds, and the page reloads by itself. If the new version can't be prepared, Canon goes back to the version you had and says so on the card. This works when Canon was started with `start-canon.bat` / `start-canon.command` (also in the background); a git copy with changes of its own is left for you to update with git. In Docker, Canon only says that there is a new version: update it on the server with `docker compose pull`, then `docker compose up -d`.
- **Updating Canon by hand**: make a backup, close the Canon window (in the background: right-click Canon's icon → **Exit**), put the new version's files over the old ones (or `git pull`), then start `start-canon.bat` again (in the background: open **Canon** from the Start menu). It installs and rebuilds what changed. The database is upgraded on the first start, and a copy of it from before the upgrade is kept in `data/pre-upgrade/` (the newest three). If the new version has a problem, that copy lets you go back: see `docs/UPGRADING.md`. An older Canon refuses to open a database that a newer Canon has upgraded, so it cannot damage it. What changed in each version: `CHANGELOG.md`.
- **Moving to Docker** (a server or NAS): make a backup on the office PC, start Canon on the new machine (`docker compose pull`, then `docker compose up -d`: the image comes ready-made from GitHub), then restore the backup there with **Restore from a file…** (or as described under "Restoring a backup" in `docs/DOCKER.md`). Your IT helper can do this in a few minutes.

**If the computer is lost** (stolen, broken, or a new one):

```flow
[Every day] Canon makes a backup: one encrypted file with the database and every archived year
It goes to the backup folder (a USB drive, a synced folder) | And to the church's Google Drive or storage bucket, when connected
[New computer] Install Canon (or Docker) and start it: it is empty, with keys of its own
**Copy to this computer** from Google Drive or the storage bucket | Or **Restore from a file…** from the USB drive
**Restore**, typing the **recovery key** the backup names
The church's data is back — members, records, the books and the archived years
```

**Updating from inside Canon:**

```flow
[Administrator] About Canon → **Updates** → **Update now…**
[Canon] Makes a backup, gets the new version from GitHub, and restarts
[Canon] Installs what it needs and rebuilds (a minute or two)
The new version starts and upgrades the database, keeping a copy | It can't be prepared: Canon goes back to the version you had, and says so
```

### Backups to Google Drive {#google-drive}

Canon can send every backup to a **Canon backups** folder in the church's Google Drive as well, and keep the newest ones there. It works the same on the office PC and in Docker.
- Canon only sends **encrypted** backups (an encrypted Canon's always are; before 0.19.0, set a backup password first). Google never has the keys, so it can't read the backups.
- Each backup is complete: the archived years are inside it (since 0.19.3), so a Drive copy alone restores everything.
- Canon can see and delete only the files it puts in that folder, never the rest of the Drive.
- Canon signs in to Google with your church's **own Google sign-in client**, made once in Google Cloud. That takes about 10 minutes and costs nothing.

Use the church's Google account, not someone's personal one, so the backups stay with the church when people change.

**1. Make a Google Cloud project** (on any computer, once)

1. Open [console.cloud.google.com](https://console.cloud.google.com) and sign in with the church's Google account. If asked, agree to the terms; no payment details are needed.
2. In the bar at the top, open the project list and press **New project**. Name it, e.g. `Canon backups`, press **Create**, then choose that project in the same list.

**2. Switch on the Google Drive API**

3. In the menu (☰), open **APIs & Services → Library**. Search for **Google Drive API**, open it and press **Enable**.

**3. Describe the sign-in screen**

4. In the menu, open **Google Auth Platform** (in some accounts: **APIs & Services → OAuth consent screen**) and press **Get started**.
5. **App information**: an app name your people will recognise, e.g. `Canon – Grace Church`, and a support e-mail (the church account). Press **Next**.
6. **Audience**:
   - **External** for an ordinary Google account.
   - **Internal** if the church uses Google Workspace and only its own accounts will connect.

   Press **Next**, give a contact e-mail, tick the agreement, and press **Create**.
7. **Data Access** (or **Scopes**): press **Add or remove scopes**, type `drive.file` in the filter, tick **…/auth/drive.file** ("See, edit, create and delete only the specific Google Drive files you use with this app"), press **Update**, then **Save**. Add nothing else.
8. **Audience → Publishing status**: press **Publish app** and confirm, so it is **In production**.
   - In "Testing", Google ends Canon's sign-in after 7 days, and backups stop until someone connects again.
   - With only the `drive.file` permission, Google doesn't need to review the app.
   - With **Internal**, there is no publishing step.

**4. Make the sign-in client**

9. Open **Google Auth Platform → Clients** (or **APIs & Services → Credentials → Create credentials → OAuth client ID**) and press **Create client**.
10. **Application type: TV and Limited Input devices**. This type lets Canon sign in with a code instead of a web address, which is what makes it work on an office PC or in Docker. Name it `Canon`, then press **Create**.
11. Copy the **Client ID** (it ends with `.apps.googleusercontent.com`) and the **Client secret** (it usually starts with `GOCSPX-`). Keep them like a password.

**5. Connect Canon**

12. In Canon: [Settings → Backups](/settings?tab=backups). (A Canon from before 0.19.0 that isn't encrypted yet: press **Encrypt now…** first, or set a backup password under **Encryption**.)
13. In **Google Drive**, paste the **Client ID** and **Client secret** and press **Save**.
14. Press **Connect Google Drive**. Canon shows a code such as `ABCD-EFGH` and a link, **google.com/device**.
15. On any computer or phone, open google.com/device, enter the code, choose the church's Google account and press **Allow**.
    - Google may say it "hasn't verified this app". That's your church's own app: press **Advanced**, then **Go to…**.
16. Back in Canon, the card shows **Connected** with the account's e-mail within a few seconds.

**Afterwards**

- **What gets sent:** after every backup (**Back up now** and the automatic ones), Canon sends it to **Canon backups** in that Drive. **Keep the newest in Drive** says how many stay there; older ones are deleted. A backup made with `npm run backup` is sent at the next half-hourly check. The card shows the last upload, or what went wrong.
- **Send the newest backup now** sends it straight away, e.g. to try the connection.
- **Backups in Drive** lists them. **Copy to this computer** puts one in **Saved backups**, so you can restore it from there. On another computer, Canon asks for the backup password.
- **Disconnect** stops the uploads and makes Google forget Canon's access. The backups already in Drive stay. You can also remove access at [myaccount.google.com/connections](https://myaccount.google.com/connections).
- **Restoring an older backup** keeps the Drive connection, as it keeps the backup folder.
- **What Canon stores:** the client secret and Google's sign-in token are kept in Canon's database. Keep the office PC and Canon's backups as safe as the Drive itself.

**If something goes wrong**

- *"The Google Drive API is not switched on"*: do step 3, wait a minute, and try again.
- *"Google does not recognise the Client ID and secret"*: copy them again (step 11). The client type must be **TV and Limited Input devices**; a "Web application" or "Desktop" client doesn't work here.
- *Backups stop after about a week with "Google ended Canon's access"*: the app is still in Testing. Do step 8, then **Connect Google Drive** again.
- *The code expired*: you have about 30 minutes to enter it. Press **Connect Google Drive** for a new one.
- *The Drive is full*: free some space there, or lower **Keep the newest in Drive**.
- *Someone deleted the "Canon backups" folder*: Canon makes a new one at the next upload.

### Backups to a storage bucket (S3) {#backup-storage}

Canon can also send every backup to a **bucket** at a storage service: Amazon S3, Cloudflare R2, Backblaze B2, DigitalOcean Spaces, or the church's own S3 server (such as MinIO). Use it beside Google Drive, or instead of it. It suits a church whose IT helper already has such an account; otherwise Google Drive is simpler.
- Canon sends only the backups of an **encrypted** Canon, just as they are. The storage never has the keys, so it can't read them.
- Each backup is complete: one copy and the **recovery key** bring everything back.
- Canon only **adds** backups there. It never deletes any, so its key doesn't need that right: someone who breaks into Canon's computer then can't delete the copies too.

**Setting it up**

1. At the storage service, make a **private bucket**, for example `church-backups`.
2. Add a rule there (often called a **lifecycle rule**) that deletes files after, say, 180 days. Canon doesn't remove old copies there. Choose a time much longer than the time between backups.
3. If the service offers **versioning** or a **lock** on files, turn it on: a file that is replaced or deleted can then still be recovered.
4. Make an **access key** for this bucket only, which may list, read and write files. Leave out deleting if the service lets you.
5. In Canon, open [Settings → Backups](/settings?tab=backups) → **Backup storage (S3)** → **Connect a storage**. Enter the **Storage address** (for Amazon, only the **Region**), the **Bucket**, the **Access key ID** and the **Secret access key**, and press **Connect**. Canon asks the storage before it saves anything, and says what is wrong if it doesn't answer.
6. Press **Send the newest backup now**, then **Test a restore**.

From then on every backup, made by hand or automatically, is sent by itself.

**Test a restore** fetches the newest copy, opens it and reads it through, then says when it was made and how many members and services it holds. The church's data isn't touched. Do it now and then: a backup that has never been opened is only a hope.

**Restoring**

1. On a new computer, start Canon and connect the same storage, as in step 5.
2. Press **Backups in the storage**, then **Copy to this computer** next to the one you want.
3. It is now in **Saved backups**: press **Restore**. On another computer than the one that made it, Canon asks for the **recovery key**.

Canon never restores by itself.

**Good to know**

- **Disconnect** makes Canon forget the key. The copies stay; remove the key at the storage service too.
- **Restoring an older backup** keeps the connection, as it keeps the backup folder.
- Keep the storage's sign-in with the church's records, but **apart from the recovery key**: whoever has both can read the church's data.
- *"The storage does not accept this key"*: copy the ID and the secret again; the secret is often shown only once, so you may need a new key.
- *"The bucket is in another region or at another address"*: enter the region the message names, or the address on the bucket's own page.
- *"The storage does not let this key do that"*: the key must be allowed to list the bucket, and to read and write files in it.

## FAQ and troubleshooting

**"Someone else changed this … after you opened it."**
Two people edited the same service details, service record or member at the same time. Canon keeps the first save and refuses the second instead of silently overwriting it, and says who changed it and when. Copy anything you typed, reload the page to see their changes, then make yours again.

**Chinese text is garbled when I open an export in Excel.**
Canon's exports are Excel files. CSV files still import: if one became garbled after you saved it, save it again as **CSV UTF-8**. Canon also reads CSV files saved in Chinese encodings.

**The slides use the wrong Chinese font.**
Slides use fonts installed on the projector computer. Choose another font in [Slide templates](/slide-templates) (e.g. 黑体 or 楷体), or install the font on that computer.

**In the downloaded Word bulletin or PowerPoint, a melody has bar lines but no numbers or Chinese words.**
Canon draws these melodies on the server, with the server's fonts. Windows, Mac and the Docker image have what it needs. On a Linux computer running Canon directly, install a Chinese font and a monospace one (on Debian or Ubuntu: `sudo apt-get install fonts-noto-cjk fonts-dejavu-core`) and restart Canon; its log says when they are missing.

**The booklet pages come out in the wrong order.**
Print double-sided and choose **flip on short edge**, then fold the stack in half. Print one test copy first.

**Canon asks me to sign in again after an update.**
That is normal if the address or port changed, after 14 days, or when your password or two-step sign-in was changed or reset. Just sign in again; nothing is lost. If pages look old after an update, press Ctrl+F5.

**Canon doesn't open.**
On the office PC, the "Canon server" window must stay open. Double-click `start-canon.bat` again (on a Mac, `start-canon.command`). If Canon stops by itself (an error), the window starts it again after 10 seconds (up to 10 times); closing the window or pressing Ctrl+C stops it for good. What happened is written to `data/logs/canon-<date>.log` (the last 30 days are kept) — send that file to your IT helper.

**Canon runs in the background (an icon by the clock).**
Your IT helper can set Canon up to start with the computer, without a window (`docs/ADMINISTRATION.md`). Its icon by the clock (under **^** at first) shows a green dot while Canon is running and a grey one when it isn't. Click it to open Canon. Right-click it to see or copy the address other computers use, to start Canon, or **Exit** to stop Canon properly. To start it again, open **Canon** from the Start menu, or restart the computer.

**A hymn has no words.**
It was imported from a hymnal index. Open it in the Library and type the words (under your licence).

**Claude can't see something.**
Check **Settings → AI / MCP → Module access** and press **Save AI access**.
