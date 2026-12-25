// Canon's front door (0.22.0 audit): whose word it takes for a visitor's address, a burst of guesses, uploads from
// someone without a link, bodies it can't read, and what a browser is told about https. Fictional data.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Request } from 'express';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'canon-door-'));
process.env.CANON_DB = path.join(tmp, 'canon.db');
const { createApp } = await import('../server/app.ts');
const { createUser, loginThrottle, loginTried } = await import('../server/auth.ts');
const { seed } = await import('../server/seed/index.ts');
const { updateSettings } = await import('../server/repo/settings.ts');
const X = await import('../server/lib/proxies.ts');
const D = await import('../server/db.ts');

let server: http.Server;
let base = '';
let port = 0;
before(async () => {
  await seed();
  await createUser({ username: 'second', display_name: 'Test second', password: 'correct-horse-7', role: 'admin' });
  await createUser({ username: 'door', display_name: 'Test door', password: 'correct-horse-7', role: 'admin' });
  server = createApp().listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  port = (server.address() as AddressInfo).port;
  base = `http://127.0.0.1:${port}/api`;
});
after(() => {
  server.close();
  D.closeDb();
  fs.rmSync(tmp, { recursive: true, force: true });
});
const login = (password: string, ip?: string, username = 'door') => fetch(`${base}/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(ip ? { 'X-Forwarded-For': ip } : {}) }, body: JSON.stringify({ username, password }) });

test('only this computer, and the proxies an administrator lists, are believed about a visitor’s address', () => {
  assert.equal(X.believed('127.0.0.1'), false, 'nobody, until there is a proxy');
  updateSettings({ trust_proxy: true });
  assert.equal(X.believed('127.0.0.1'), true);
  assert.equal(X.believed('::ffff:127.0.0.1'), true);
  assert.equal(X.believed('::1'), true);
  for (const a of ['192.0.2.7', '10.255.254.253', '172.31.255.7', '203.0.113.9', '', undefined]) assert.equal(X.believed(a), false, String(a));
  updateSettings({ trusted_proxies: '10.255.254.253, 172.31.255.0/28' });
  assert.equal(X.believed('10.255.254.253'), true);
  assert.equal(X.believed('::ffff:172.31.255.7'), true);
  assert.equal(X.believed('172.31.255.99'), false);
  for (const bad of ['192.168.1.0/16', 'my-proxy', '10.0.0.1/33', '10.0.0.1/28/3', '0.0.0.0/0']) assert.ok('error' in X.parseProxies(bad), bad);
  updateSettings({ trusted_proxies: '' });
});

test('an address many people share gets a limit of its own, and the checklist hears of the proxy', () => {
  const via = (peer: string, headers: Record<string, string> = {}) => ({ ip: peer, socket: { remoteAddress: peer }, headers }) as unknown as Request;
  const alone = via('192.0.2.20');
  const proxied = via('192.0.2.21', { 'x-forwarded-for': '198.51.100.4' });
  assert.equal(X.sharedAddress(alone), false);
  assert.equal(X.unlistedProxy(), null);
  assert.equal(X.sharedAddress(proxied), true);
  assert.equal(X.sharedAddress(proxied), true);
  assert.equal(X.unlistedProxy(), null, 'one made-up header is no proxy');
  for (const n of [5, 6]) X.sharedAddress(via('192.0.2.21', { 'x-forwarded-for': `198.51.100.${n}` }));
  assert.deepEqual(X.unlistedProxy(), { address: '192.0.2.21', where: 'elsewhere' });
  assert.equal(X.sharedAddress(via('127.0.0.1')), true, 'a proxy on this computer that doesn’t say who the visitor is');
  for (let i = 0; i < 8; i++) for (const r of [alone, proxied]) loginTried(r, 'someone');
  assert.equal(loginThrottle(alone), true);
  assert.equal(loginThrottle(proxied), false, 'eight typos by eight people don’t shut the church out');
  for (let i = 0; i < 92; i++) loginTried(proxied, 'someone');
  assert.equal(loginThrottle(proxied), true, 'but there is a limit');
  for (let i = 0; i < 92; i++) loginTried(via('192.0.2.20', { 'x-forwarded-for': '198.51.100.9' }), 'someone');
  assert.equal(loginThrottle(via('192.0.2.20', { 'x-forwarded-for': '198.51.100.9' })), true, 'tries with and without the header count together');
});

test('in Docker, a container beside Canon is believed; the gateway, where Docker Desktop’s visitors arrive from, is not', () => {
  const real = os.networkInterfaces;
  process.env.CANON_DOCKER = '1';
  os.networkInterfaces = () => ({ eth0: [{ address: '172.18.0.2', netmask: '255.255.0.0', family: 'IPv4', mac: '', internal: false, cidr: '172.18.0.2/16' }] });
  try {
    X.forgetNetworks();
    assert.equal(X.believed('172.18.0.3'), true, 'the tunnel’s container');
    assert.equal(X.believed('::ffff:172.18.0.1'), false, 'the gateway');
    assert.equal(X.sharedAddress({ ip: '172.18.0.1', socket: { remoteAddress: '172.18.0.1' }, headers: {} } as unknown as Request), true);
    updateSettings({ trusted_proxies: '172.18.0.1' });
    assert.equal(X.believed('172.18.0.1'), true, 'unless an administrator enters it');
  } finally {
    updateSettings({ trusted_proxies: '' });
    os.networkInterfaces = real;
    delete process.env.CANON_DOCKER;
    X.forgetNetworks();
  }
  assert.deepEqual(X.defaultRoutes('Iface\tDestination\tGateway\tFlags\neth0\t00000000\t010012AC\t0003\neth0\t000012AC\t00000000\t0001\n'), ['172.18.0.1']);
});

test('X-Forwarded-For passes on addresses only', () => {
  assert.equal(X.cleanForwarded('1.2.3.4 Sign-in OK for admin, 198.51.100.4'), '198.51.100.4');
  assert.equal(X.cleanForwarded('198.51.100.4:5123, [2001:db8::1]:443, 2001:db8::2'), '198.51.100.4, 2001:db8::1, 2001:db8::2');
  assert.equal(X.cleanForwarded('nonsense'), undefined);
  assert.equal(X.cleanForwarded('9.9.9.9, unknown'), undefined, 'an address the visitor typed is not taken for one the proxy wrote');
});

test('someone who isn’t signed in can’t make Canon hold a large body; someone signed in can send one', async () => {
  const big = JSON.stringify({ username: 'x'.repeat(150_000), password: 'x' });
  const post = (headers: Record<string, string>) => fetch(`${base}/people`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: big });
  assert.equal((await post({})).status, 413);
  assert.equal((await post({ Cookie: `canon_session_${(await import('../server/config.ts')).config.port}=ended` })).status, 401, 'a sign-in that has ended: said, not “too large”');
  const r = await login('correct-horse-7', '198.51.100.77', 'second');
  assert.equal(r.status, 200);
  const cookie = r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  const csrf = ((await r.json()) as { csrf: string }).csrf;
  assert.equal((await post({ Cookie: cookie, 'x-csrf-token': csrf })).status, 400, 'read, and refused for what it says');
});

test('a number written any other way than an id is refused before the gate', async () => {
  for (const p of ['2.0', '0x2', '1e2', '+2', '%202']) assert.equal((await fetch(`${base}/services/${p}/assignments`)).status, 400, p);
  assert.equal((await fetch(`${base}/services/2/assignments`)).status, 401);
});

test('a burst of guesses sent at the same moment is counted as it arrives', async () => {
  const statuses = (await Promise.all(Array.from({ length: 30 }, () => login('guess-guess', '198.51.100.30')))).map((r) => r.status);
  assert.ok(statuses.filter((s) => s === 401).length <= 8, statuses.join(' '));
  assert.ok(statuses.filter((s) => s === 429).length >= 22);
  assert.equal((await login('correct-horse-7', '198.51.100.31')).status, 200, 'from elsewhere it signs in');
  // right passwords use up nothing
  for (let i = 0; i < 9; i++) assert.equal((await login('correct-horse-7', '198.51.100.31')).status, 200);
});

test('an upload without a link, or without signing in, is refused before its file is read', async () => {
  updateSettings({ modules: { bookkeeping: true } as never });
  for (const url of ['/api/upload/no-such-link', '/api/self/claims/1/files']) {
    const status = await new Promise<number>((done, fail) => {
      // says a large file is coming, and never sends it: the answer comes all the same
      const r = http.request({ port, host: '127.0.0.1', method: 'POST', path: url, headers: { 'Content-Type': 'image/jpeg', 'Content-Length': 10_000_000 } }, (res) => {
        done(res.statusCode!);
        r.destroy();
      });
      r.on('error', fail);
      r.setTimeout(5000, () => fail(new Error(`${url} waited for the file`)));
      r.write('x');
    });
    assert.ok(status >= 400 && status < 500, `${url}: ${status}`);
  }
});

test('a body that isn’t JSON, or is too large, is answered as JSON without the inner workings', async () => {
  const bad = await fetch(`${base}/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"username":' });
  assert.equal(bad.status, 400);
  assert.deepEqual(await bad.json(), { error: 'Canon could not read that request.' });
  const big = await fetch(`${base}/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'x'.repeat(3_000_000) }) });
  assert.equal(big.status, 413);
  assert.ok(!(await big.text()).includes('node_modules'));
});

test('https is asked of browsers only at the public https address', async () => {
  updateSettings({ public_url: 'https://canon.example.org' });
  const hsts = (headers: Record<string, string>) => new Promise<string | undefined>((done, fail) => {
    http.get({ port, host: '127.0.0.1', path: '/api/me', headers }, (res) => {
      res.resume();
      done(res.headers['strict-transport-security']);
    }).on('error', fail);
  });
  assert.match(await hsts({ Host: 'canon.example.org', 'X-Forwarded-Proto': 'https' }) ?? '', /max-age=\d+/);
  assert.equal(await hsts({ Host: 'canon.example.org' }), undefined);
  assert.equal(await hsts({ Host: 'localhost:3000' }), undefined);
});

test('an administrator locked out gets a new password on Canon’s own computer (npm run reset-admin)', async () => {
  const { spawnSync } = await import('node:child_process');
  const run = (name: string) => spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', 'scripts/reset-admin.ts', name], { cwd: path.resolve(import.meta.dirname, '..'), env: { ...process.env, NODE_TEST_CONTEXT: '' }, encoding: 'utf8' });
  const none = run('nobody');
  assert.equal(none.status, 1);
  assert.match(none.stderr, /Administrators: .*door/);
  const r = run('door');
  assert.equal(r.status, 0, r.stderr);
  const password = r.stdout.match(/New password for door: (\S+)/)![1];
  assert.equal((await login('correct-horse-7', '198.51.100.40')).status, 401);
  const ok = await login(password, '198.51.100.40');
  assert.equal(ok.status, 200);
  assert.equal(((await ok.json()) as { user: { must_change_password: boolean | number } }).user.must_change_password ? 1 : 0, 1, 'changed at the first sign-in');
});

test('what someone can act on is said: a full disk, a busy database, a rule of the books; a link’s token stays out of the log', async () => {
  D.run("CREATE TRIGGER t_rule BEFORE INSERT ON sessions BEGIN SELECT RAISE(ABORT, 'A posted journal cannot be changed: reverse it instead.'); END");
  try {
    const r = await login('correct-horse-7', '198.51.100.78', 'second');
    assert.equal(r.status, 409);
    assert.match(((await r.json()) as { error: string }).error, /reverse it instead/);
  } finally {
    D.run('DROP TRIGGER t_rule');
  }
  const { failureAnswer, logPath } = await import('../server/api.ts');
  assert.match(failureAnswer({ code: 'SQLITE_FULL' })!.error, /disk .* is full/);
  assert.equal(failureAnswer({ code: 'ENOSPC' })!.status, 507);
  assert.equal(failureAnswer({ code: 'SQLITE_BUSY' })!.status, 503);
  assert.equal(failureAnswer({ code: 'SQLITE_CONSTRAINT_NOTNULL' })!.status, 400);
  assert.equal(failureAnswer({ code: 'SQLITE_IOERR' }), null);
  assert.equal(logPath('/api/share/hT5pUBLIC-SHARE-TOKEN'), '/api/share/…');
  assert.equal(logPath('/api/services/12/assignments'), '/api/services/12/assignments');
});

test('a refused save of someone’s rota roles isn’t in the change log', async () => {
  const pid = Number(D.run("INSERT INTO people (first_name) VALUES ('Rota')").lastInsertRowid);
  const r = await login('correct-horse-7', '198.51.100.79', 'second');
  const headers = { 'Content-Type': 'application/json', Cookie: r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; '), 'x-csrf-token': ((await r.json()) as { csrf: string }).csrf };
  assert.equal((await fetch(`${base}/people/${pid}/roles`, { method: 'PUT', headers, body: JSON.stringify({ role_ids: [999_999] }) })).status, 409);
  assert.equal(D.all("SELECT id FROM change_log WHERE entity = 'people' AND entity_id = ?", pid).length, 0);
});
