// Several roles for one account (0.22.1): it may do what any of them allows, in the app and through an AI connection;
// External guest stands alone; a role in use stays; approvers are shown with the accounts, and asked about when an
// approver's account is removed. Fictional data.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'canon-several-roles-'));
process.env.CANON_DB = path.join(tmp, 'canon.db');

const { createApp } = await import('../server/app.ts');
const { createUser, firstAdminId } = await import('../server/auth.ts');
const { seed } = await import('../server/seed/index.ts');
const { db, get, run } = await import('../server/db.ts');
const S = await import('../server/repo/settings.ts');
const P = await import('../shared/permissions.ts');
const { roleDef, gateRequest, isAdmin } = await import('../server/lib/permissions.ts');
const { effectiveAccess, piiFor, allowedTools } = await import('../server/mcp.ts');
const C = await import('../server/repo/bk-claims.ts');
const B = await import('../server/repo/bookkeeping.ts');
const { asActor } = await import('../server/lib/actor.ts');

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Session = { cookie: string; csrf: string };
let server: Server;
let base = '';
let admin: Session;

async function login(username: string): Promise<Session> {
  const r = await fetch(`${base}/api/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password: 'correct-horse-5' }) });
  assert.equal(r.status, 200, username);
  return { cookie: r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; '), csrf: ((await r.json()) as Json).csrf };
}
async function call(who: Session, method: string, url: string, body?: unknown) {
  const r = await fetch(`${base}/api${url}`, {
    method, headers: { 'Content-Type': 'application/json', Cookie: who.cookie, 'X-CSRF-Token': who.csrf }, body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: r.status, body: (await r.json().catch(() => null)) as Json };
}
const person = (first: string) => Number(run("INSERT INTO people (first_name, last_name, status, email) VALUES (?, 'Rolls', 'member', ?)", first, `${first.toLowerCase()}@example.org`).lastInsertRowid);
const roleOfUser = (id: number) => get<{ role: string }>('SELECT role FROM users WHERE id = ?', id)?.role;

before(async () => {
  await seed();
  S.updateSettings({ modules: { ...S.getSettings().modules, lending: true, equipment: true, bookkeeping: true } });
  await createUser({ username: 'boss', display_name: 'Test boss', password: 'correct-horse-5', role: 'admin' });
  server = createApp().listen(0, '127.0.0.1');
  server.keepAliveTimeout = 120_000;
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  admin = await login('boss');
});
after(async () => {
  await new Promise((r) => server.close(r));
  try {
    db.close();
  } catch { /* ignore */ }
  fs.rmSync(tmp, { recursive: true, force: true });
});

const GET: Record<string, string> = {
  services: '/services', templates: '/templates', library: '/songs', volunteers: '/rota', members: '/people', coworkers: '/coworkers', groups: '/groups',
  meetings: '/meetings', records: '/records', contributions: '/reports/offerings', lending: '/lending/books', equipment: '/equipment', bookkeeping: '/bookkeeping/overview',
};

test('every pair of roles may do exactly what either allows, in the app and through an AI connection', () => {
  const keys = P.BUILTIN_ROLES.map((r) => r.key).filter((k) => k !== 'guest');
  const mcp = S.getSettings().mcp;
  const cfg = { ...mcp, enabled: true, expose_member_pii: true, modules: Object.fromEntries(Object.keys(mcp.modules).map((m) => [m, 'write'])) } as typeof mcp;
  const scopes = new Set(['canon:read', 'canon:write']);
  const order = { off: 0, read: 1, write: 2 } as Record<string, number>;
  for (const a of keys) for (const b of keys.filter((k) => k !== a)) {
    const both = `${a}+${b}`;
    const [ra, rb, r] = [roleDef(a), roleDef(b), roleDef(both)];
    for (const m of P.PERM_MODULES) {
      assert.equal(P.rank(r.access[m]), Math.max(P.rank(ra.access[m]), P.rank(rb.access[m])), `${both} ${m}`);
      for (const method of ['GET', 'POST']) {
        const [ga, gb, g] = [a, b, both].map((role) => gateRequest({ role }, method, GET[m]) === null);
        assert.equal(g, ga || gb, `${method} ${GET[m]} as ${both}`);
      }
    }
    for (const f of ['admin', 'member_details', 'sensitive_fields', 'reopen_counts'] as const) assert.equal(r[f], ra[f] || rb[f], `${both} ${f}`);
    for (const m of Object.keys(cfg.modules) as Parameters<typeof effectiveAccess>[0][]) {
      const [ea, eb, e] = [a, b, both].map((role) => order[effectiveAccess(m, cfg, scopes, role)]);
      assert.equal(e, Math.max(ea, eb), `AI ${m} as ${both}`);
    }
    assert.equal(piiFor(cfg, both), piiFor(cfg, a) || piiFor(cfg, b));
    const tools = (role: string) => allowedTools(cfg, scopes, role).map((t) => t.name);
    const of = new Set(tools(both));
    for (const t of [...tools(a), ...tools(b)]) assert.ok(of.has(t), `${t} as ${both}`);
  }
});

test('a role Canon doesn’t know adds nothing beside one it does', () => {
  const r = roleDef('librarian+no-such-role');
  assert.deepEqual([r.unknown, r.admin, r.access.lending, r.access.members], [undefined, false, 'edit', 'none']);
  assert.equal(roleDef('nope+neither').unknown, true);
  assert.match(gateRequest({ role: 'nope+neither' }, 'GET', '/people')!, /no access/);
  assert.equal(roleDef('treasurer+librarian').name.en, 'Treasurer, Librarian');
  assert.equal(roleDef('treasurer+librarian').name.zh, '财务、图书管理员');
});

test('an administrator gives an account several roles; External guest stands alone; a role in use stays', async () => {
  const pid = person('Terry');
  const add = (role: string, person_id: number | null, username: string) => call(admin, 'POST', '/users', { username, display_name: username, password: 'correct-horse-5', role, person_id });
  assert.equal((await add('librarian+guest', pid, 'terry')).status, 400);
  assert.equal((await add('librarian+nope', pid, 'terry')).status, 400);
  assert.equal((await add('+', pid, 'terry')).status, 400);
  assert.equal((await add('librarian+planner', null, 'terry')).status, 400, 'still a church member’s account');
  const made = await add('librarian+treasurer+librarian', pid, 'terry');
  assert.equal(made.status, 200);
  const uid = made.body.id as number;
  assert.equal(roleOfUser(uid), 'treasurer+librarian', 'each once, in the order of the roles list');
  run('UPDATE users SET must_change_password = 0 WHERE id = ?', uid);

  const terry = await login('terry');
  assert.equal((await call(terry, 'GET', '/lending/books')).status, 200);
  assert.equal((await call(terry, 'GET', '/reports/offerings')).status, 200);
  assert.equal((await call(terry, 'GET', '/users')).status, 403);
  assert.equal((await call(terry, 'POST', '/groups', { name: { en: 'No' }, kind: 'cell_group' })).status, 403);
  assert.equal((await call(terry, 'GET', '/me')).body.user.role_def.name.en, 'Treasurer, Librarian');

  // a role that is somebody's second one can't be archived or deleted
  const own = (await call(admin, 'POST', '/access-roles', { name: { en: 'Song leader' }, access: { library: 'edit' } })).body.key as string;
  assert.equal((await call(admin, 'PATCH', `/users/${uid}`, { role: `treasurer+${own}` })).status, 200);
  assert.equal((await call(terry, 'GET', '/lending/books')).status, 200, 'the treasurer role reads it still');
  assert.equal((await call(terry, 'POST', '/lending/books', {})).status, 403, 'no longer a librarian: from the next request on');
  assert.equal((await call(admin, 'PUT', `/access-roles/${own}/archived`, { archived: true })).status, 409);
  assert.equal((await call(admin, 'DELETE', `/access-roles/${own}`)).status, 409);
  assert.equal((await call(admin, 'GET', '/access-roles')).body.use[own], 1);
  assert.equal((await call(admin, 'PATCH', `/users/${uid}`, { role: 'guest+treasurer' })).status, 400);
  assert.equal((await call(admin, 'PATCH', `/users/${uid}`, { role: 'treasurer' })).status, 200);
  assert.equal((await call(admin, 'DELETE', `/access-roles/${own}`)).status, 200);
});

test('administrators keep their own administrator role, beside others or alone', async () => {
  const me = get<{ id: number }>("SELECT id FROM users WHERE username = 'boss'")!.id;
  assert.equal((await call(admin, 'PATCH', `/users/${me}`, { role: 'treasurer+librarian' })).status, 400);
  assert.equal((await call(admin, 'PATCH', `/users/${me}`, { role: 'admin+treasurer' })).status, 200);
  assert.ok(isAdmin({ role: roleOfUser(me)! }));
  S.deleteMeta('first_admin_id');
  assert.equal(firstAdminId(), me, 'found as an administrator beside another role');
  assert.equal((await call(admin, 'GET', '/users')).status, 200);
});

test('combinations that leave one person to do what two should are pointed out', () => {
  const of = (...k: string[]) => k.map((x) => roleDef(x));
  const custom = { ...roleDef('librarian'), key: 'books', access: { ...roleDef('librarian').access, bookkeeping: 'edit' as const } };
  assert.equal(P.dutiesTogether(of('treasurer')).length, 0);
  assert.equal(P.dutiesTogether(of('librarian', 'planner')).length, 0);
  assert.match(P.dutiesTogether(of('treasurer', 'secretary')).join(), /Adds members and pays claims/);
  assert.match(P.dutiesTogether([roleDef('editor'), custom]).join(), /Counts the offerings/);
  assert.match(P.dutiesTogether(of('treasurer'), true).join(), /Approves claims and pays them/);
  assert.equal(P.dutiesTogether(of('admin', 'treasurer'), true).length, 0);
});

test('the accounts list shows who approves claims; removing an approver’s account asks whether that ends too', async () => {
  const web = <T,>(fn: () => T) => asActor({ user_id: null, user_name: 'Test', via: 'web' }, fn);
  const [ann, ben, cal] = ['Ann', 'Ben', 'Cal'].map(person);
  const youth = web(() => B.saveTag('ministries', null, { code: 'YTH', name: { en: 'Youth' } } as never)) as { id: number };
  web(() => C.saveApprover(null, { person_id: ann, ministry_ids: [youth.id], max_amount: 50000 }));
  web(() => C.saveApprover(null, { person_id: ben }));
  web(() => C.saveApprover(null, { person_id: cal, active: false }));
  const list = async () => (await call(admin, 'GET', '/users/approvers')).body;
  let l = await list();
  assert.deepEqual(l.approvers.map((a: Json) => [a.name, a.max_amount, a.ministries?.[0]?.en ?? null, a.waiting]), [['Ann Rolls', 50000, 'Youth', 0], ['Ben Rolls', null, null, 0]]);

  // a claim Ben approved, waiting for a second approval
  const claim = Number(run("INSERT INTO bk_claims (person_id, claimant, status, number, revision) VALUES (?, 'Cal Rolls', 'submitted', 'T-31', 3)", cal).lastInsertRowid);
  run("INSERT INTO bk_claim_approvals (claim_id, person_id, name, decision, round) VALUES (?, ?, 'Ben Rolls', 'approved', 3)", claim, ben);
  l = await list();
  assert.equal(l.approvers.find((a: Json) => a.person_id === ben).waiting, 1);

  const account = async (username: string, person_id: number) => (await call(admin, 'POST', '/users', { username, display_name: username, password: 'correct-horse-5', role: 'viewer', person_id })).body.id as number;
  const [ua, ub] = [await account('ann', ann), await account('ben', ben)];
  assert.equal((await call(admin, 'DELETE', `/users/${ua}`)).status, 200);
  assert.ok((await list()).approvers.some((a: Json) => a.person_id === ann), 'the account only: still an approver');
  assert.equal((await call(admin, 'DELETE', `/users/${ub}?stop_approving=1`)).status, 200);
  assert.ok(!(await list()).approvers.some((a: Json) => a.person_id === ben));
  assert.equal(roleOfUser(ub), undefined);

  S.updateSettings({ modules: { ...S.getSettings().modules, bookkeeping: false } });
  assert.deepEqual(await list(), { on: false, approvers: [] });
  const viewer = await call(await login('terry'), 'GET', '/users/approvers');
  assert.equal(viewer.status, 403);
});
