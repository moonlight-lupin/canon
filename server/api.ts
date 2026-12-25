import { encryptionRoutes } from './routes/encryption.ts';
import { isSqliteError } from './lib/sqlite.ts';
import fs from 'node:fs';
import { uploadLinkInfo, uploadViaLink } from './repo/scores.ts';
import { rolesChosen } from './repo/access-roles.ts';
import { forAttendees, serviceByAttendeeToken } from './repo/attendee-link.ts';
import { publicUrl } from './lib/public-url.ts';
import { addressForOthers } from './lib/lan.ts';
import { lendingSelfRoutes } from './routes/lending-self.ts';
import { accountToken as lendingAccountToken } from './repo/lending-self.ts';
import { claimsSelfRoutes, sessionToken as claimsSessionToken } from './routes/claims-self.ts';
import { lendingRoutes } from './routes/lending.ts';
import { bookkeepingRoutes } from './routes/bookkeeping.ts';
import { equipmentRoutes } from './routes/equipment.ts';
import { lendingCounts } from './repo/lending.ts';
import { equipmentCounts } from './repo/equipment.ts';
import { bookkeepingCounts } from './repo/bk-export.ts';
import path from 'node:path';
// REST API for the web app. All business logic lives in ./repo; this file wires HTTP to it.
import express, { type NextFunction, type Request, type Response } from 'express';
import { z, ZodError } from 'zod';
import * as S from '../shared/schemas.ts';
import type { Lang } from '../shared/types.ts';
import { RefError } from '../shared/bible.ts';
import { BIBLE_SOURCES, MAX_SERVICE_LANGS, langInfo } from '../shared/languages.ts';
import { libraryRoutes } from './routes/library.ts';
import { spaceRoutes } from './routes/spaces.ts';
import { exportRoutes } from './routes/export.ts';
import { groupRoutes } from './routes/groups.ts';
import { emailRoutes } from './routes/email.ts';
import { backupRoutes } from './routes/backups.ts';
import { designRoutes, publicDesignRoutes } from './routes/design.ts';
import { presentationRoutes } from './routes/presentation.ts';
import { csvRoutes } from './routes/csv.ts';
import { bibleRoutes } from './routes/bible.ts';
import { calendarRoutes } from './routes/calendar.ts';
import { h, id, sendFile, str, tooMany, apiRouter, onePathSpelling } from './routes/helpers.ts';
import { peopleRoutes } from './routes/people.ts';
import { recordRoutes } from './routes/records.ts';
import { serviceRoutes } from './routes/services.ts';
import { adminRoutes } from './routes/admin.ts';
import {
  authenticate, createUser, endSession, getUser, hashPassword, listUsers, loginHalfway, loginTried, loginOk, loginRetryAfter, loginThrottle,
  requireAdmin, requireUser, sessionUser, startSession, userCount, verifyPassword, wallOf, secondStep, secondStepTicket, LOCK_MINUTES, letIn,
  endSessionsOf, ticketUsername, useTotpStep, csrfOk, totpSecretOf,
  firstAdminId, memberLinkProblem, personLinkProblem, twoStepRequired,
} from './auth.ts';
import { all, get, run, tx } from './db.ts';
import { currentApprovals, deleteApprover, getClaim, listApprovers, listClaims } from './repo/bk-claims.ts';
import { config } from './config.ts';
import { asActor } from './lib/actor.ts';
import { viewerScrub } from './lib/viewer-scrub.ts';
import { ledGroups } from './lib/leaders.ts';
import { logChange } from './repo/changelog.ts';
import * as reg from './repo/registers.ts';
import * as vol from './repo/volunteers.ts';
import * as lib from './repo/library.ts';
import * as bible from './repo/bible.ts';
import * as svc from './repo/services.ts';
import * as cong from './repo/congregations.ts';
import * as bg from './repo/backgrounds.ts';
import * as images from './repo/images.ts';
import { libraryChecks } from './repo/checks.ts';
import * as grp from './repo/groups.ts';
import { renderService } from './repo/render.ts';
import { songUsage } from './repo/history.ts';
import { getSettings, setMeta, updateSettings, type Settings } from './repo/settings.ts';
import { fileForToken } from './repo/downloads.ts';
import { isAdmin, roleDef } from './lib/permissions.ts';
import { hashRecoveryCode, isOldRecoveryHash, newRecoveryCodes, newSecret, otpauthUri, totpStep } from './lib/totp.ts';
import { sealField, currentFieldKey } from './lib/secret-field.ts';
import { checkSetupCode, clearSetupCode } from './lib/setup-code.ts';
import { makeLimiter, addressKey } from './lib/rate-limit.ts';
import { markNoticesSeen, notifyAccount, unreadNotices } from './repo/account-notices.ts';
import { revokeUserGrants } from './oauth.ts';
import QRCode from 'qrcode';
import { withRights } from '../shared/bible-rights.ts';
import { seesSensitiveFields } from './lib/permissions.ts';
import { allows } from '../shared/permissions.ts';
import { churchToday } from './lib/dates.ts';
import { computerZone, validZone } from '../shared/dates.ts';

export const api = apiRouter();
api.use(onePathSpelling);

// ---------------------------------------------------------------- public: session & setup

api.get('/me', (req, res) => {
  const u = sessionUser(req);
  // leads: the groups this account's member leads (the screens offer recording their meetings)
  // role_def: what the account's role allows (the screens use it to show what may be changed)
  // first_admin: the administrator who set Canon up (reminded to link their account to their member record)
  // two_step: recovery codes left, and whether some are of the kind made before 0.19.9 (the profile suggests new ones)
  // notices: unread notices about the account's own sign-in (a recovery code used, two-step sign-in reset …)
  res.json({ user: u ? { ...u, csrf: undefined, leads: ledGroups(u.person_id), role_def: roleDef(u.role), first_admin: u.id === firstAdminId(), two_step: twoStepInfo(u.id), notices: unreadNotices(u.id) } : null, csrf: u?.csrf ?? null, needsSetup: userCount() === 0 });
});

function twoStepInfo(userId: number) {
  const codes = JSON.parse(get<{ recovery_codes: string }>('SELECT recovery_codes FROM users WHERE id = ?', userId)?.recovery_codes || '[]') as string[];
  return { recovery_left: codes.length, recovery_old: codes.some(isOldRecoveryHash) };
}

// Guesses at the setup code: ten per address in 15 minutes (it is 60 random bits: this is for good measure)
const setupTries = makeLimiter(10, 15 * 60_000);

api.post('/setup', h(async (req, res) => {
  const key = addressKey(req.ip);
  if (setupTries.over(key)) throw tooMany('Too many tries — wait a few minutes, then enter the setup code again.', setupTries.retryAfter(key));
  // the setup code Canon printed when it started (its window, its log, data/run/setup-code.txt): whoever first reaches
  // a new Canon over the network can't make themselves its administrator (0.19.9 review)
  if (userCount() > 0) {
    setupTries.add(key);
    throw Object.assign(new Error('Already set up'), { status: 409 });
  }
  if (!checkSetupCode(req.body?.setup_code)) {
    setupTries.add(key);
    throw Object.assign(new Error('Enter the setup code shown where Canon is running (its window or log; on Docker, docker compose logs canon). It is also in data/run/setup-code.txt.'), { status: 403, code: 'setup_code' });
  }
  const b = z.object({
    setup_code: z.string().max(40).optional(),
    username: z.string().min(2), display_name: z.string().min(1), password: z.string().min(8),
    church_name: S.L10nSchema.optional(),
    languages: z.array(S.LangSchema).min(1).max(8).optional(),
    ui_lang: S.LangSchema.optional(),
  }).parse(req.body);
  const user = await createUser({ username: b.username, display_name: b.display_name, password: b.password, role: 'admin' });
  clearSetupCode();
  setMeta('first_admin_id', String(user.id));
  if (b.ui_lang) run('UPDATE users SET lang = ? WHERE id = ?', b.ui_lang, user.id);
  // onboarded: false says so explicitly; otherwise a church name alone looks like a v0.1 church set up before onboarding
  const patch: Partial<Settings> = { onboarded: false };
  if (b.church_name) patch.church_name = b.church_name;
  if (b.languages) {
    patch.languages = b.languages;
    patch.default_languages = b.languages.slice(0, MAX_SERVICE_LANGS);
    patch.bibles = Object.fromEntries(b.languages.map((l) => [l, langInfo(l).bibles[0]?.code]).filter(([, c]) => c));
  }
  updateSettings(patch);
  const csrf = startSession(req, res, user);
  return { user, csrf };
}));

const tooManySignIns = (req: express.Request) => tooMany('Too many attempts — try again in a few minutes.', loginRetryAfter(req));

/** A sign-in refused, in the log: where from and why, never the username (people type their password there). */
const logRefused = (req: express.Request, why: string) => console.warn(`Sign-in refused (${why}) from ${req.ip ?? 'an unknown address'}`);

api.post('/login', h(async (req, res) => {
  if (loginThrottle(req)) throw tooManySignIns(req);
  const b = z.object({ username: z.string().max(200), password: z.string().max(1000) }).parse(req.body);
  loginTried(req, b.username);
  const r = await authenticate(b.username, b.password, req);
  // an account that is waiting answers like a wrong password: the answer never tells which usernames exist (0.19.0 review)
  if (!r || 'locked' in r) {
    logRefused(req, 'wrong username or password');
    throw Object.assign(new Error(`Wrong username or password. After several wrong tries an account waits a little (up to ${LOCK_MINUTES} minutes).`), { status: 401 });
  }
  // two-step sign-in: the code comes next (POST /login/code); this address's tries are forgiven only once it is right
  if ('second_step' in r) loginHalfway(req, b.username);
  if ('second_step' in r) return { second_step: true, ticket: secondStepTicket(r.second_step, r.trusted) };
  loginOk(req, r.user.username);
  const csrf = startSession(req, res, r.user);
  return { user: r.user, csrf };
}));

api.post('/login/code', h((req, res) => {
  const ip = req.ip ?? '';
  if (loginThrottle(req)) throw tooManySignIns(req);
  const b = z.object({ ticket: z.string().max(100), code: z.string().max(40) }).parse(req.body);
  const who = ticketUsername(b.ticket);
  loginTried(req, who);
  const user = secondStep(b.ticket, b.code, ip);
  if (!user) {
    logRefused(req, 'wrong two-step code');
    throw Object.assign(new Error('That code is not right, has expired or was just used: wait for the next code. Sign in again if it keeps failing.'), { status: 401 });
  }
  loginOk(req, user.username);
  const csrf = startSession(req, res, user);
  return { user, csrf };
}));

api.post('/logout', (req, res) => {
  // signing out needs the session's own token (another site can't sign anyone out); without a session, nothing to do
  const u = sessionUser(req);
  if (u && !csrfOk(req, u)) return res.status(403).json({ error: 'Sign out from Canon itself.' });
  endSession(req, res);
  res.json({ ok: true });
});

// Public read-only share page for a service (names only, no contact details).
api.get('/share/:token', h((req) => {
  const full = svc.serviceByShareToken(String(req.params.token));
  // a licensed version's text goes online only if its licence allows it (Library → Bible); else the reference only
  return withRights(renderService(full), 'online');
}));

// Public bulletin for attendees (one link per service): the order, words and announcements — no serving team or notes.
api.get('/bulletin/:token', h((req) => withRights(forAttendees(renderService(serviceByAttendeeToken(String(req.params.token)))), 'online')));

// Sheet music from a phone through an upload link (0.15.5): the song it is for, and one page per request.
api.get('/upload/:token', h((req) => uploadLinkInfo(String(req.params.token))));
// the link is checked before the file is read: 11 MB isn't taken in from someone without one (0.22.0 audit)
api.post('/upload/:token', (req, _res, next) => {
  uploadLinkInfo(String(req.params.token));
  next();
}, express.raw({ type: () => true, limit: '11mb' }), h((req) => {
  const data = req.body as Buffer;
  if (!Buffer.isBuffer(data) || !data.length) throw Object.assign(new Error('Choose a file.'), { status: 400 });
  const name = typeof req.query.name === 'string' && req.query.name ? req.query.name : 'sheet music';
  return uploadViaLink(String(req.params.token), { name, mime: String(req.get('content-type') ?? '').split(';')[0].trim(), data });
}));

// Short-lived download links (made by AI agents: canon_get_service format "downloads"): one file each, no sign-in needed.
api.get('/dl/:token', h(async (req, res) => sendFile(res, await fileForToken(String(req.params.token)))));

// Public assets such as the church logo (used by the share page and login screen).
api.use(publicDesignRoutes);

// About Canon: version information (no church data).
const PKG = JSON.parse(fs.readFileSync(path.join(config.root, 'package.json'), 'utf8')) as { version: string; license: string };
api.get('/about', (_req, res) => {
  res.json({
    name: 'Canon',
    version: PKG.version,
    license: PKG.license,
    schema: (get<{ user_version: number }>('PRAGMA user_version')?.user_version) ?? 0,
    // the Node.js version: for signed-in users (About Canon), not for anyone who asks
    ...(sessionUser(_req) ? { node: process.versions.node } : {}),
    // a test copy of the church's data: no e-mail, no Google Drive, no backup storage (the screens say so)
    ...(config.testCopy ? { test_copy: true } : {}),
  });
});

// ---------------------------------------------------------------- everything below needs a session

// lending library self-service: members on their phones, no Canon account (routes/lending-self.ts)
api.use(lendingSelfRoutes);
// expense claims on a phone: claimants and approvers, no Canon account needed (routes/claims-self.ts)
api.use(claimsSelfRoutes);

api.use(requireUser);
// the change log records who is making each change
api.use((req, _res, next) => asActor({ user_id: req.user?.id ?? null, user_name: req.user?.display_name ?? null, via: 'web', congregation_id: wallOf(req.user), sensitive: seesSensitiveFields(req.user) }, next));
// read-only accounts: no members' contact details, notes or birth years (server/lib/viewer-scrub.ts)
api.use(viewerScrub);

// expense claims: someone signed in claims (or approves) as their linked member, without an e-mailed code
api.post('/me/claims-session', h((req) => claimsSessionToken(req.user?.person_id ?? null)));
// the lending library: a member signed in to Canon borrows, renews and returns as themselves (a book's label, My loans)
api.post('/me/lending-session', h((req) => lendingAccountToken(req.user?.person_id)));

// where links for other people point (share links, e-mails): the public address, else this computer's network address
api.get('/link-base', (req, res) => {
  res.json({ base: addressForOthers(`${req.protocol}://${req.get('host')}`), public: !!publicUrl() });
});

api.patch('/me', h(async (req) => {
  const b = z.object({ lang: S.LangSchema.optional(), display_name: z.string().min(1).optional(), current_password: z.string().max(1000).optional(), new_password: z.string().min(8).max(1000).optional() }).parse(req.body);
  const u = req.user!;
  if (b.new_password) {
    const row = get<{ password_hash: string }>('SELECT password_hash FROM users WHERE id = ?', u.id)!;
    if (!b.current_password || !(await verifyPassword(b.current_password, row.password_hash))) {
      throw Object.assign(new Error('Current password is wrong'), { status: 400 });
    }
    // the password an administrator chose is to be replaced, not kept
    if (u.must_change_password && b.new_password === b.current_password) {
      throw Object.assign(new Error('Choose a password of your own, not the one you were given.'), { status: 400 });
    }
    run('UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?', await hashPassword(b.new_password), u.id);
    // a new password signs the account out everywhere else (someone who knew the old one may be signed in)
    endSessionsOf(u.id, req);
  }
  if (b.lang) run('UPDATE users SET lang = ? WHERE id = ?', b.lang, u.id);
  if (b.display_name) run('UPDATE users SET display_name = ? WHERE id = ?', b.display_name, u.id);
  return getUser(u.id);
}));

// ---------------------------------------------------------------- two-step sign-in (my profile)

api.post('/me/two-step/setup', h(async (req) => {
  // while it is on, setting it up again would turn it off without the password (0.19.0 review): turn it off first
  if (get<{ totp_enabled: number }>('SELECT totp_enabled FROM users WHERE id = ?', req.user!.id)?.totp_enabled) {
    throw Object.assign(new Error('Two-step sign-in is on. To use another phone, turn it off (with your password), then set it up again.'), { status: 409 });
  }
  const secret = newSecret();
  // kept sealed with this Canon's keys (0.19.9 review): a copy of the accounts alone can't make the codes
  run('UPDATE users SET totp_secret = ?, totp_enabled = 0, totp_last_step = NULL WHERE id = ?', sealField(secret, currentFieldKey()), req.user!.id);
  const issuer = `Canon · ${(getSettings().church_name.en || Object.values(getSettings().church_name).find(Boolean) || 'church').slice(0, 40)}`;
  const uri = otpauthUri(secret, req.user!.username, issuer);
  return { secret, uri, qr: await QRCode.toDataURL(uri, { margin: 1, width: 220 }) };
}));
/** The account's own password, again (to change how it signs in): a session left open on a shared PC isn't enough. */
async function confirmPassword(userId: number, password: string | undefined) {
  const row = get<{ password_hash: string }>('SELECT password_hash FROM users WHERE id = ?', userId)!;
  if (!password || !(await verifyPassword(password, row.password_hash))) throw Object.assign(new Error('Password is wrong'), { status: 400 });
}
api.post('/me/two-step/enable', h(async (req) => {
  const b = z.object({ code: z.string().max(20), password: z.string().max(1000).optional() }).parse(req.body);
  // the password first (0.19.9 review: turning it on needed only the session), and a wrong one doesn't use the code up
  await confirmPassword(req.user!.id, b.password);
  const secret = totpSecretOf(req.user!.id);
  const step = secret ? totpStep(secret, b.code) : null;
  // the code that turns it on is used up too: it can't then sign in
  if (step === null || !useTotpStep(req.user!.id, step)) throw Object.assign(new Error('That code is not right. Check the time on your phone and try the newest code.'), { status: 400 });
  const codes = newRecoveryCodes();
  run('UPDATE users SET totp_enabled = 1, recovery_codes = ? WHERE id = ?', JSON.stringify(codes.map(hashRecoveryCode)), req.user!.id);
  endSessionsOf(req.user!.id, req);
  logChange({ entity: 'users', entity_id: req.user!.id, action: 'update', summary: 'Two-step sign-in turned on' });
  // they did it here and now: an e-mail (if it wasn't them, they hear of it), no notice in Canon
  notifyAccount(req.user!.id, 'two_step_on', { ip: req.ip ?? null }, { inApp: false });
  return { recovery_codes: codes };
}));
// New recovery codes (all of them replaced): when they run low, or to replace the shorter ones made before 0.19.9
api.post('/me/two-step/recovery-codes', h(async (req) => {
  const b = z.object({ password: z.string().max(1000) }).parse(req.body);
  await confirmPassword(req.user!.id, b.password);
  if (!get<{ totp_enabled: number }>('SELECT totp_enabled FROM users WHERE id = ?', req.user!.id)?.totp_enabled) {
    throw Object.assign(new Error('Two-step sign-in is off.'), { status: 409 });
  }
  const codes = newRecoveryCodes();
  run('UPDATE users SET recovery_codes = ? WHERE id = ?', JSON.stringify(codes.map(hashRecoveryCode)), req.user!.id);
  logChange({ entity: 'users', entity_id: req.user!.id, action: 'update', summary: 'New recovery codes' });
  notifyAccount(req.user!.id, 'recovery_codes_new', { ip: req.ip ?? null }, { inApp: false });
  return { recovery_codes: codes };
}));
api.post('/me/two-step/disable', h(async (req) => {
  const b = z.object({ password: z.string().max(1000) }).parse(req.body);
  await confirmPassword(req.user!.id, b.password);
  if (twoStepRequired(req.user)) throw Object.assign(new Error(getSettings().security.require_all_2fa ? 'This church requires two-step sign-in for every account.' : 'This church requires two-step sign-in for administrators.'), { status: 400 });
  run("UPDATE users SET totp_enabled = 0, totp_secret = NULL, recovery_codes = '[]', totp_last_step = NULL WHERE id = ?", req.user!.id);
  endSessionsOf(req.user!.id, req);
  logChange({ entity: 'users', entity_id: req.user!.id, action: 'update', summary: 'Two-step sign-in turned off' });
  notifyAccount(req.user!.id, 'two_step_off', { ip: req.ip ?? null }, { inApp: false });
  return { ok: true };
}));

// Notices about the account's own sign-in, read (they show above every page until then)
api.post('/me/notices/seen', h((req) => {
  const b = z.object({ ids: z.array(z.number().int()).max(100).optional() }).parse(req.body ?? {});
  markNoticesSeen(req.user!.id, b.ids);
}));

// Viewers may change their own language/password above; other writes are blocked in requireUser.

api.get('/users', requireAdmin, h(() => listUsers()));
api.post('/users', requireAdmin, h(async (req) => {
  const b = z.object({
    username: z.string().min(2), display_name: z.string().min(1), password: z.string().min(8),
    /** a role's key, or several joined by + (0.22.1) */
    role: z.string().min(1).max(500),
    /** the church member the account belongs to (required, except for an external guest) */
    person_id: z.number().int().nullable().optional(),
  }).parse(req.body);
  b.role = rolesChosen(b.role);
  const personId = b.person_id ?? null;
  const problem = (personId && personLinkProblem(personId, null)) || memberLinkProblem(null, b.role, personId);
  if (problem) throw Object.assign(new Error(problem), { status: 400 });
  const { person_id: _p, ...fields } = b;
  // the administrator chose the password: the person chooses their own at their first sign-in
  const created = await createUser({ ...fields, must_change: true });
  if (personId) run('UPDATE users SET person_id = ? WHERE id = ?', personId, created.id);
  const u = getUser(created.id)!;
  logChange({ entity: 'users', entity_id: u.id, action: 'create', after: { username: u.username, display_name: u.display_name, role: u.role, person_id: u.person_id ?? null } });
  return u;
}));
api.patch('/users/:id', requireAdmin, h(async (req) => {
  const b = z.object({
    role: z.string().min(1).max(500).optional(), password: z.string().min(8).optional(), display_name: z.string().optional(),
    person_id: z.number().int().nullable().optional(),
    congregation_id: z.number().int().nullable().optional(),
    /** a lost phone: turn the account's two-step sign-in off so they can sign in and set it up again */
    reset_two_step: z.literal(true).optional(),
    /** waiting after wrong passwords: let them in now (0.20.2) */
    let_in: z.literal(true).optional(),
  }).parse(req.body);
  const uid = id(req);
  if (b.role && !roleDef(b.role).admin && uid === req.user!.id) throw Object.assign(new Error('You cannot demote yourself'), { status: 400 });
  const before = getUser(uid);
  if (!before) throw Object.assign(new Error('That account does not exist.'), { status: 404 });
  if (b.role) b.role = rolesChosen(b.role, before.role);
  // a change of role or member keeps the account a church member's (or an external guest's)
  if (b.role !== undefined || b.person_id !== undefined) {
    const role = b.role ?? before.role;
    const personId = b.person_id !== undefined ? b.person_id : before.person_id ?? null;
    const problem = (b.person_id && personLinkProblem(b.person_id, uid)) || memberLinkProblem(uid, role, personId);
    if (problem) throw Object.assign(new Error(problem), { status: 400 });
  }
  if (b.role) run('UPDATE users SET role = ? WHERE id = ?', b.role, uid);
  if (b.reset_two_step) run("UPDATE users SET totp_enabled = 0, totp_secret = NULL, recovery_codes = '[]', totp_last_step = NULL WHERE id = ?", uid);
  // a new password also ends the account's wait; someone else's is to be changed at their next sign-in
  if (b.password) run('UPDATE users SET password_hash = ?, failed_logins = 0, locked_until = NULL, must_change_password = ? WHERE id = ?', await hashPassword(b.password), uid === req.user!.id ? 0 : 1, uid);
  // the person hears of a reset of their two-step sign-in (in Canon, and by e-mail): if they didn't ask for it, they need to know
  if (b.reset_two_step) notifyAccount(uid, 'two_step_reset', { by: req.user!.display_name }, { inApp: uid !== req.user!.id });
  // either signs the account out everywhere (a lost or stolen phone, a password someone else knew) and disconnects its
  // AI assistants; an administrator doing it to their own account stays signed in where they did it
  if (b.password || b.reset_two_step) {
    endSessionsOf(uid, uid === req.user!.id ? req : undefined);
    revokeUserGrants(uid);
  }
  // a new password ends every wait too (the guide: Reset password ends the wait)
  if (b.let_in || b.password) letIn(uid);
  if (b.display_name) run('UPDATE users SET display_name = ? WHERE id = ?', b.display_name, uid);
  if (b.congregation_id !== undefined) run('UPDATE users SET congregation_id = ? WHERE id = ?', b.congregation_id, uid);
  if (b.person_id !== undefined) run('UPDATE users SET person_id = ? WHERE id = ?', b.person_id, uid);
  const after = getUser(uid);
  const pick = (u: typeof after) => (u ? { username: u.username, display_name: u.display_name, role: u.role, person_id: u.person_id ?? null, congregation_id: u.congregation_id ?? null } : null);
  logChange({ entity: 'users', entity_id: uid, action: 'update', before: pick(before), after: pick(after), summary: b.password ? 'Password changed' : b.let_in ? 'Let in after wrong passwords' : undefined });
  return after;
}));
/**
 * Who approves expense claims, for the accounts list (while book-keeping is on): their limits, and the claims they
 * approved that wait for a second approval — which would no longer count theirs, should they stop approving.
 */
api.get('/users/approvers', requireAdmin, h(() => {
  if (!getSettings().modules.bookkeeping) return { on: false, approvers: [] };
  const waiting = listClaims({ status: 'submitted' }).map((c) => getClaim(c.id));
  const names = new Map(all<{ id: number; name: string }>('SELECT id, name FROM bk_ministries').map((m) => [m.id, JSON.parse(m.name) as unknown]));
  return {
    on: true,
    approvers: listApprovers().filter((a) => a.active).map((a) => ({
      person_id: a.person_id, name: a.name, max_amount: a.max_amount, ministries: a.ministry_ids?.map((m) => names.get(m)).filter(Boolean) ?? null,
      waiting: waiting.filter((c) => currentApprovals(c).some((x) => x.person_id === a.person_id)).length,
    })),
  };
}));
api.delete('/users/:id', requireAdmin, h((req) => {
  const uid = id(req);
  if (uid === req.user!.id) throw Object.assign(new Error('You cannot delete yourself'), { status: 400 });
  const gone = getUser(uid);
  tx(() => {
    if (gone) logChange({ entity: 'users', entity_id: uid, action: 'delete', before: { username: gone.username, display_name: gone.display_name, role: gone.role } });
    // an approver approves on their phone too, without an account: the administrator says whether that ends as well
    const approver = req.query.stop_approving === '1' && gone?.person_id ? listApprovers().find((a) => a.person_id === gone.person_id) : undefined;
    if (approver) deleteApprover(approver.id);
    run('DELETE FROM users WHERE id = ?', uid);
  });
}));

// ---------------------------------------------------------------- settings & dashboard

api.get('/settings', h((req) => {
  const s = { ...getSettings(), computer_zone: computerZone() };
  // SMTP account details are for administrators only.
  return isAdmin(req.user) ? s : { ...s, smtp: { ...s.smtp, host: '', user: '', reply_to: '' } };
}));
api.patch('/settings', requireAdmin, h((req) => {
  const b = z.object({
    church_name: S.L10nSchema.optional(),
    church_address: z.string().max(500).optional(),
    church_contact: z.string().max(500).optional(),
    ccli_license: z.string().max(50).optional(),
    languages: z.array(S.LangSchema).min(1).max(8).optional(),
    bibles: z.record(S.LangSchema, z.string().max(20)).optional(),
    default_languages: z.array(S.LangSchema).min(1).max(MAX_SERVICE_LANGS).optional(),
    season_colours: z.boolean().optional(),
    bulletin_cover: z.enum(['plain', 'cross', 'logo', 'verse']).optional(),
    onboarded: z.boolean().optional(),
    bilingual_layout: z.enum(['parallel', 'stacked']).optional(),
    paper: z.enum(['a4-booklet', 'a4', 'a5', 'letter-booklet', 'letter']).optional(),
    slide_theme: z.enum(['dark', 'light']).optional(),
    default_start_time: z.string().regex(/^\d{2}:\d{2}$/).optional(),
    // "" = this computer's own (Docker: the TZ variable)
    time_zone: z.string().max(60).refine((z) => z === '' || validZone(z), 'Choose a time zone from the list.').optional(),
  }).parse(req.body);
  return updateSettings(b as Partial<Settings>);
}));

api.get('/dashboard', h((req) => {
  const today = churchToday();
  // the optional modules' numbers, when they are on and this account may read them
  const on = getSettings().modules;
  const role = roleDef(req.user!.role);
  const in8w = churchToday(new Date(Date.now() + 56 * 86400_000));
  // soonest first (a list with both ends comes newest first: with several services ahead the dashboard showed the
  // furthest as "Next service" — found with the 0.19.7 sample church)
  const upcoming = svc.listServices({ from: today, to: in8w })
    .sort((a, b) => `${a.date} ${a.start_time ?? ''}`.localeCompare(`${b.date} ${b.start_time ?? ''}`));
  // each part only for a role that may read it (0.19.10: a librarian saw member counts and members' birthdays)
  const reads = (m: Parameters<typeof allows>[1]) => allows(role, m, 'read');
  return {
    upcoming: reads('services') ? upcoming.slice(0, 6).map((s) => ({ ...s, warnings: reads('volunteers') ? vol.rosterWarnings(s.id) : [] })) : null,
    members: reads('members') ? reg.memberStats() : null,
    birthdays: reads('members') ? reg.upcomingBirthdays(14).map((b) => ({ ...b, name: reg.displayName(b.person), person_id: b.person.id, person: undefined })) : null,
    coworkers: reads('coworkers') ? reg.listCoworkers({ active: true }).length : null,
    library: !reads('library') ? null : {
      songs: get<{ n: number }>('SELECT COUNT(*) n FROM songs')!.n,
      texts: get<{ n: number }>('SELECT COUNT(*) n FROM texts')!.n,
      // the installed versions, by language (a verse count says little)
      bibles: all<{ code: string; lang: string; name: string }>('SELECT code, lang, name FROM bible_translations WHERE code IN (SELECT DISTINCT translation FROM bible_verses) ORDER BY lang, code'),
    },
    lending: on.lending !== false && allows(role, 'lending', 'read') ? lendingCounts() : null,
    equipment: on.equipment !== false && allows(role, 'equipment', 'read') ? equipmentCounts() : null,
    bookkeeping: on.bookkeeping === true && allows(role, 'bookkeeping', 'read') ? bookkeepingCounts() : null,
  };
}));

// ---------------------------------------------------------------- people & households

api.use(peopleRoutes);

// ---------------------------------------------------------------- volunteers

api.get('/teams', h(() => vol.teamsWithRoles()));
// a team is also a "Serving team" group (its roster); the two stay in step
api.post('/teams', h((req) => vol.teams.get(grp.createTeam(S.TeamInput.parse(req.body)))));
api.patch('/teams/:id', h((req) => {
  grp.updateTeam(id(req), S.TeamInput.partial().parse(req.body));
  return vol.teams.get(id(req));
}));
api.delete('/teams/:id', h((req) => grp.deleteTeam(id(req))));
api.post('/roles', h((req) => vol.roles.insert(S.RoleInput.parse(req.body))));
api.patch('/roles/:id', h((req) => vol.roles.update(id(req), S.RoleInput.partial().parse(req.body))));
api.delete('/roles/:id', h((req) => vol.roles.remove(id(req))));
api.put('/roles/:id/members', h((req) => vol.setRoleMembers(id(req), z.array(z.number().int()).parse(req.body.person_ids))));

api.get('/unavailability', h((req) => vol.listUnavailability(str(req.query.from), str(req.query.to))));
api.post('/unavailability', h((req) => vol.unavailability.insert(S.UnavailabilityInput.parse(req.body))));
api.delete('/unavailability/:id', h((req) => vol.unavailability.remove(id(req))));

api.get('/rota', h((req) => {
  const from = str(req.query.from) ?? churchToday();
  const to = str(req.query.to) ?? new Date(Date.now() + 56 * 86400_000).toISOString().slice(0, 10);
  return vol.rota(from, to, Number(req.query.congregation) || undefined);
}));
api.post('/rota/autofill', h((req) => vol.autofill(z.array(z.number().int()).min(1).parse(req.body.service_ids))));

api.post('/services/:id/assignments', h((req) => {
  const b = z.object({ role_id: z.number().int(), person_id: z.number().int(), status: z.enum(['scheduled', 'confirmed', 'declined']).optional() }).parse(req.body);
  return vol.assign(id(req), b.role_id, b.person_id, b.status);
}));
api.patch('/assignments/:id', h((req) => vol.assignments.update(id(req), z.object({ status: z.enum(['scheduled', 'confirmed', 'declined']).optional(), notes: z.string().nullable().optional() }).parse(req.body))));
api.delete('/assignments/:id', h((req) => vol.assignments.remove(id(req))));
api.get('/services/:id/warnings', h((req) => vol.rosterWarnings(id(req))));

// ---------------------------------------------------------------- library

api.get('/songs', h((req) => lib.searchSongs(str(req.query.q), str(req.query.category))));
// When each song was last sung (before ?before=YYYY-MM-DD, default today) and how often in the 12 months before.
api.get('/songs/usage', h((req) => {
  const before = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().parse(str(req.query.before));
  return Object.fromEntries([...songUsage(null, { before })].map(([sid, u]) => [sid, { last_used: u.last_used, times_12m: u.times }]));
}));
api.get('/songs/:id', h((req) => lib.songs.get(id(req))));
api.post('/songs', h((req) => lib.songs.insert(S.SongInput.parse(req.body))));
api.patch('/songs/:id', h((req) => lib.songs.update(id(req), S.SongInput.partial().parse(req.body))));
api.delete('/songs/:id', h((req) => lib.songs.remove(id(req))));

api.get('/texts', h((req) => lib.searchTexts(str(req.query.q), str(req.query.category))));
api.get('/texts/:id', h((req) => lib.texts.get(id(req))));
api.post('/texts', h((req) => lib.texts.insert(S.TextInput.parse(req.body))));
api.patch('/texts/:id', h((req) => lib.texts.update(id(req), S.TextInput.partial().parse(req.body))));
api.delete('/texts/:id', h((req) => lib.texts.remove(id(req))));

api.get('/bible/translations', h(() => bible.translations()));
api.get('/bible/catalog', h(() => {
  const have = new Map(bible.translations().map((t) => [t.code, t.verses]));
  return Object.values(BIBLE_SOURCES).map((b) => ({ ...b, imported: have.get(b.code) ?? 0, job: bible.importJobs.get(b.code) ?? null }));
}));
api.post('/bible/import', requireAdmin, h((req) => bible.startImport(z.string().parse(req.body.code))));
api.get('/bible/passage', h((req) => {
  const ref = z.string().min(1).parse(req.query.ref);
  const lang = S.LangSchema.parse(req.query.lang ?? 'en') as Lang;
  const translation = str(req.query.translation)?.toUpperCase();
  if (translation) bible.checkTranslation(translation, lang); // 404 not installed, 400 wrong language
  return bible.passage(ref, lang, translation);
}));
api.get('/bible/search', h((req) => bible.searchBible(z.string().min(2).parse(req.query.q), str(req.query.translation) ?? 'KJV')));

// ---------------------------------------------------------------- service records (attendance, visitors, offerings)

api.use(recordRoutes);

// ---------------------------------------------------------------- library check (languages that drift apart, duplicates)

api.get('/library/checks', h((req) => libraryChecks({ bibles: req.query.bibles !== '0' })));

// ---------------------------------------------------------------- slide backgrounds (Library)

const rawPicture = express.raw({ type: ['image/png', 'image/jpeg', 'image/webp'], limit: '11mb' });
api.get('/backgrounds', h(() => bg.listBackgrounds()));
api.post('/backgrounds', rawPicture, h((req) => bg.saveBackground(null, str(req.query.name), req.get('content-type') ?? '', req.body as Buffer)));
api.put('/backgrounds/:id', rawPicture, h((req) => bg.saveBackground(id(req), undefined, req.get('content-type') ?? '', req.body as Buffer)));
api.patch('/backgrounds/:id', h((req) => bg.renameBackground(id(req), z.object({ name: z.string().max(120) }).parse(req.body).name)));

// ---------------------------------------------------------------- Library → Images (pictures on slides of their own)

api.get('/images', h((req) => images.listImages(str(req.query.q) ?? '')));
api.post('/images', rawPicture, h((req) => images.saveImage(null, str(req.query.name), req.get('content-type') ?? '', req.body as Buffer)));
api.put('/images/:id', rawPicture, h((req) => images.saveImage(id(req), undefined, req.get('content-type') ?? '', req.body as Buffer)));
api.patch('/images/:id', h((req) => images.updateImage(id(req), z.object({ name: z.string().max(120).optional(), fit: z.string().max(20).optional() }).parse(req.body))));
api.delete('/images/:id', h((req) => images.deleteImage(id(req))));
api.delete('/backgrounds/:id', h((req) => bg.deleteBackground(id(req))));

// ---------------------------------------------------------------- congregations

api.get('/congregations', h(() => cong.listCongregations()));
const CongregationInput = z.object({
  name: S.L10nSchema.optional(), code: z.string().max(8).optional(), languages: z.array(S.LangSchema).max(3).optional(),
  color: z.string().max(20).optional(), active: z.boolean().optional(), sort: z.number().int().optional(),
});
api.post('/congregations', requireAdmin, h((req) => cong.saveCongregation(null, CongregationInput.parse(req.body) as Partial<cong.Congregation>)));
api.patch('/congregations/:id', requireAdmin, h((req) => cong.saveCongregation(id(req), CongregationInput.parse(req.body) as Partial<cong.Congregation>)));
api.delete('/congregations/:id', requireAdmin, h((req) => cong.deleteCongregation(id(req))));

// ---------------------------------------------------------------- templates

api.use(serviceRoutes);

// ---------------------------------------------------------------- MCP administration

api.use(adminRoutes);
api.use(calendarRoutes);

// ---------------------------------------------------------------- feature modules (v0.2)

api.use(libraryRoutes);
api.use(spaceRoutes);
api.use(exportRoutes);
api.use(lendingRoutes);
api.use(equipmentRoutes);
api.use(bookkeepingRoutes);
api.use(groupRoutes);
api.use(emailRoutes);
api.use(backupRoutes);
api.use(encryptionRoutes);
api.use(designRoutes);
api.use(presentationRoutes);
api.use(csvRoutes);
api.use(bibleRoutes);

// ---------------------------------------------------------------- errors

/** What the person can do something about is said, not left to a log (which a full disk can't take). */
export function failureAnswer(e: { code?: string }): { status: number; error: string } | null {
  if (e.code === 'SQLITE_FULL' || e.code === 'ENOSPC') return { status: 507, error: 'The disk Canon’s data is on is full, so this was not saved. Free some space, then try again.' };
  if (/^SQLITE_(BUSY|LOCKED)/.test(String(e.code ?? ''))) return { status: 503, error: 'Canon is busy with other work, so this was not saved. Try again in a minute.' };
  if (e.code === 'SQLITE_CONSTRAINT_NOTNULL') return { status: 400, error: 'Something this needs is missing.' };
  return null;
}
/** A path for the log, without a link's token (it would open the page to whoever reads the log). */
export const logPath = (p: string) => p.split('/').map((x) => (x.length >= 16 && !/^[a-z-]+$/.test(x) ? '…' : x)).join('/');
let busyLogged = 0;
/**
 * Where something went wrong, in the log: the path only (a query can hold a name). "Canon is busy" is one line a minute: under many requests it would fill the disk.
 */
function logFailure(req: Request, e: { status?: number; message?: string }, err: unknown) {
  const where = `${req.method} ${logPath(req.baseUrl + req.path)}`;
  if (e.status !== 503) return console.error(`${where}:`, err);
  if (Date.now() - busyLogged < 60_000) return;
  busyLogged = Date.now();
  console.warn(`${where}: ${e.message} (said once a minute)`);
}
api.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof ZodError) {
    return res.status(400).json({ error: err.issues.map((i) => `${i.path.join('.') || 'input'}: ${i.message}`).join('; ') });
  }
  if (err instanceof RefError) return res.status(400).json({ error: err.message });
  const e = err as { status?: number; message?: string; code?: string };
  // what one of Canon's own rules in the database says, e.g. "A posted journal cannot be changed"
  if (isSqliteError(e) && (e.code === 'SQLITE_CONSTRAINT_TRIGGER' || /UNIQUE|FOREIGN KEY|CHECK/.test(e.message ?? ''))) {
    return res.status(409).json({ error: e.message });
  }
  if (!e.status || e.status >= 500) logFailure(req, e, err);
  const known = failureAnswer(e);
  if (known) return res.status(known.status).json({ error: known.error });
  const n = e as { needs_password?: boolean; needs_recovery?: boolean; recovery_id?: string | null; retry_after?: number };
  // every "too many" says when to try again (0.19.9 review)
  if (e.status === 429) res.setHeader('Retry-After', String(Math.max(1, Math.ceil(n.retry_after ?? 60))));
  // what the computer or the database said (with its paths) is for the log, not for whoever asked
  const inner = !e.status && /^(E[A-Z]{3,}|SQLITE_|ERR_)/.test(String(e.code ?? ''));
  res.status(e.status ?? 500).json({ error: inner ? 'Something went wrong in Canon. The log has the details.' : e.message ?? 'Server error', ...(e.code === 'setup_code' ? { code: e.code } : {}), ...(n.needs_password ? { needs_password: true } : {}), ...(n.needs_recovery ? { needs_recovery: true, recovery_id: n.recovery_id ?? null } : {}) });
});
