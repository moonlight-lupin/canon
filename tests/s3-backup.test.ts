// 0.23.0: backups to S3-type storage. The storage is a stand-in on this computer that checks every signature
// (tests/fixtures/fake-s3.ts). Fictional data.
import { test, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { BUCKET, KEY, fakeS3 } from './fixtures/fake-s3.ts';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'canon-s3-'));
process.env.CANON_DB = path.join(tmp, 'data', 'canon.db');
process.env.CANON_ENCRYPT = '1';
process.env.CANON_KEY_PROTECT = 'file';
process.env.CANON_LOG = 'off';

const { seed } = await import('../server/seed/index.ts');
await seed();
const D = await import('../server/db.ts');
const S = await import('../server/repo/settings.ts');
S.updateSettings({ backup: { ...S.getSettings().backup, dir: path.join(tmp, 'backups'), auto: 'off' } });
const B = await import('../server/repo/backups.ts');
const s3 = await import('../server/lib/s3.ts');
(await import('../server/lib/keys.ts')).makeRecoveryKey();
D.run("INSERT INTO people (first_name, last_name) VALUES ('Ruth', 'Fictional')");

const store = await fakeS3();
const form = { endpoint: store.url, region: '', bucket: BUCKET, folder: 'canon', access_key_id: KEY.id, secret_access_key: KEY.secret };
const scratchLeft = () => fs.readdirSync(path.join(tmp, 'data')).filter((n) => n.startsWith('.restore'));

beforeEach(() => {
  store.fail = null;
  store.breakOff = false;
  store.page = 1000;
});
after(async () => {
  await store.close();
  D.closeDb();
  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
});

test('requests are signed as Amazon’s own example says', () => {
  // "GET Bucket (List Objects)" in Amazon's Signature Version 4 examples, with its published example key
  const h = s3.signedHeaders({ host: 'examplebucket.s3.amazonaws.com', region: 'us-east-1', access_key_id: 'AKIAIOSFODNN7EXAMPLE', secret: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY' },
    'GET', '/', { prefix: 'J', 'max-keys': '2' }, undefined, new Date('2013-05-24T00:00:00Z'));
  assert.match(h.authorization, /Signature=34b48302e7b5fa45bde8084f4b7868a86f0a534bc59db6670ed5711ef69dc6f7$/);
});

test('the address is taken as providers show it, and what is wrong is said plainly', () => {
  const p = (x: Partial<typeof form>) => s3.parseS3({ ...form, ...x });
  assert.equal(p({ endpoint: '', region: 'eu-west-1' }).endpoint, 'https://s3.eu-west-1.amazonaws.com');
  assert.deepEqual([p({ endpoint: 's3.us-west-004.backblazeb2.com' })].map((c) => [c.endpoint, c.region])[0], ['https://s3.us-west-004.backblazeb2.com', 'us-west-004']);
  const r2 = p({ endpoint: `https://abc123.r2.cloudflarestorage.com/${BUCKET}` });
  assert.deepEqual([r2.endpoint, r2.region], ['https://abc123.r2.cloudflarestorage.com', 'auto']);
  assert.equal(p({ endpoint: `https://${BUCKET}.sgp1.digitaloceanspaces.com` }).endpoint, 'https://sgp1.digitaloceanspaces.com');
  assert.equal(p({ endpoint: 'http://minio:9000' }).endpoint, 'http://minio:9000', 'a server on the church’s own network');
  assert.equal(p({ endpoint: 'http://192.168.1.20:9000' }).endpoint, 'http://192.168.1.20:9000');
  assert.equal(p({ folder: '/canon/office/' }).folder, 'canon/office');
  assert.throws(() => p({ endpoint: 'http://storage.example.org' }), /https/);
  assert.throws(() => p({ endpoint: 'ftp://storage.example.org' }), /https/);
  assert.throws(() => p({ endpoint: 'https://storage.example.org/other/path' }), /without a path/);
  assert.throws(() => p({ endpoint: '', region: '' }), /address/);
  assert.throws(() => p({ folder: 'canon/../other' }), /folder/);
  assert.throws(() => p({ bucket: 's3://church' }), /name only/);
});

test('connecting is kept only once the storage answers; the secret key is sealed and never shown', async () => {
  await assert.rejects(s3.connectS3({ ...form, secret_access_key: 'not-the-right-one' }), /does not accept this key/);
  await assert.rejects(s3.connectS3({ ...form, access_key_id: 'SOMEONEELSE' }), /does not accept this key/);
  await assert.rejects(s3.connectS3({ ...form, bucket: 'no-such-bucket' }), /no bucket called no-such-bucket/);
  await assert.rejects(s3.connectS3({ ...form, region: 'eu-west-1' }), /enter us-east-1 as the region/);
  store.fail = { status: 200, body: '<html>a router’s page</html>' };
  await assert.rejects(s3.connectS3(form), /isn’t S3-type storage/);
  store.fail = null;
  assert.equal(s3.s3Status().connected, false);
  await s3.connectS3(form);
  const st = s3.s3Status();
  assert.deepEqual([st.connected, st.bucket, st.folder, st.region], [true, BUCKET, 'canon', 'us-east-1']);
  assert.ok(!JSON.stringify(st).includes(KEY.secret));
  assert.ok(!S.getMeta('s3')!.includes(KEY.secret), 'sealed in the database');
  // changing the folder keeps the secret key; another address needs it entered again
  await s3.connectS3({ ...form, folder: 'canon/office', secret_access_key: '' });
  assert.equal(s3.s3Status().folder, 'canon/office');
  await assert.rejects(s3.connectS3({ ...form, endpoint: 'http://localhost:1', secret_access_key: '' }), /Enter the secret access key/);
  await s3.connectS3(form);
});

test('a backup arrives whole, once; a signed request never follows a redirect', async () => {
  assert.deepEqual(await s3.listS3Backups(), []);
  const b = B.createBackup();
  // made by hand while the schedule is sending: one of the two sends it
  const before = store.calls.length;
  await Promise.all([s3.syncToS3(b, () => undefined), s3.syncToS3(b, () => undefined)]);
  assert.equal(store.calls.slice(before).filter((c) => c.startsWith('PUT')).length, 1);
  const [f] = await s3.listS3Backups();
  assert.match(f.name, new RegExp(`^${b.name.replace('.db.enc', '')}-[0-9a-f]{8}\\.db\\.enc$`));
  assert.ok(store.files.get(`canon/${f.name}`)!.data.equals(fs.readFileSync(b.path)));
  assert.equal(s3.s3Status().last?.ok, true);
  const other = await fakeS3();
  try {
    store.fail = { status: 307, body: '', headers: { location: `${other.url}/${BUCKET}` } };
    await assert.rejects(s3.listS3Backups(), /another region or at another address/);
    assert.deepEqual(other.calls, []);
  } finally {
    await other.close();
  }
});

test('only an encrypted Canon’s backups are sent, and none brought in from elsewhere', async () => {
  const plain = path.join(tmp, 'canon-2030-01-01-0900.db.enc');
  fs.writeFileSync(plain, 'CANONENC1 a backup with a password');
  await assert.rejects(s3.uploadToS3(plain), /encrypted Canon/);
  const newest = B.newestEncrypted()!;
  const copied = await B.copyFromS3((await s3.listS3Backups())[0].name);
  assert.match(path.basename(copied), /-upload\.db\.enc$/);
  assert.equal(B.listBackups().length, 2);
  assert.deepEqual(B.newestEncrypted(), newest, 'a fetched copy isn’t sent back as the newest');
  B.deleteBackup(path.basename(copied));
});

test('the listing: page after page, newest first, only Canon’s backups', async () => {
  const at = (d: number) => new Date(Date.UTC(2030, 0, d));
  const extra = ['canon/canon-2030-01-02-0900-0a1b2c3d.db.enc', 'canon/canon-2030-01-03-0900.db.enc', 'canon/canon-notes.txt', 'canon/canon-2030-01-04-0900.db', 'canon-2030-01-05-0900.db.enc'];
  extra.forEach((k, i) => store.files.set(k, { data: Buffer.from('x'), at: at(i + 2) }));
  store.page = 1;
  const names = (await s3.listS3Backups()).map((f) => f.name);
  assert.deepEqual(names.slice(0, 2), ['canon-2030-01-03-0900.db.enc', 'canon-2030-01-02-0900-0a1b2c3d.db.enc']);
  assert.equal(names.length, 3);
  for (const k of extra) store.files.delete(k);
});

test('Test a restore: the newest copy is fetched, opened and read; the data isn’t touched and nothing is left', async () => {
  const saved = B.listBackups().length;
  const r = await B.testS3Restore();
  assert.equal(r.members, D.get<{ n: number }>('SELECT COUNT(*) AS n FROM people')!.n);
  assert.equal(r.archives, 0);
  assert.equal(s3.s3Status().tested?.ok, true);
  // a copy damaged in the storage
  const [key, f] = [...store.files][0];
  const bad = Buffer.from(f.data);
  bad[bad.length - 100] ^= 1;
  store.files.set(key, { data: bad, at: f.at });
  await assert.rejects(B.testS3Restore(), /damaged/);
  assert.equal(s3.s3Status().tested?.ok, false);
  store.files.set(key, f);
  // one cut off on the way
  store.breakOff = true;
  await assert.rejects(B.testS3Restore(), /broke off/);
  await assert.rejects(B.copyFromS3(path.basename(key)), /broke off/);
  store.breakOff = false;
  assert.equal(B.listBackups().length, saved);
  assert.ok(!fs.readdirSync(path.join(tmp, 'backups')).some((n) => n.endsWith('.tmp')));
  assert.deepEqual(scratchLeft(), []);
  assert.equal(D.get<{ n: number }>("SELECT COUNT(*) AS n FROM people WHERE last_name = 'Fictional'")!.n, 1);
});

test('failures are counted, shown to administrators, and end when a backup arrives', async () => {
  const b = B.createBackup();
  store.fail = { status: 403, body: '<Error><Code>AccessDenied</Code></Error>' };
  await B.automaticBackup(() => undefined);
  assert.equal(s3.s3Failure()?.count, 1);
  const since = s3.s3Failure()!.since;
  assert.match(B.backupTrouble().s3!.error, /doesn’t need to delete/);
  await B.automaticBackup(() => undefined);
  assert.equal(s3.s3Failure()?.count, 1, 'it waits before trying again');
  await s3.syncToS3(b, () => undefined);
  assert.deepEqual([s3.s3Failure()?.count, s3.s3Failure()?.since], [2, since]);
  store.fail = null;
  await s3.syncToS3(b, () => undefined);
  assert.equal(B.backupTrouble().s3, null);
});

test('restoring a backup keeps this computer’s connection to the storage', async () => {
  const before = S.getMeta('s3');
  await s3.syncToS3(B.newestEncrypted(), () => undefined);
  s3.disconnectS3();
  const without = B.createBackup();
  S.setMeta('s3', before!);
  await B.restoreBackup(without.path);
  assert.equal(s3.s3Status().connected, true);
  assert.ok((await s3.listS3Backups()).length > 0, 'its key still opens');
});

test('a result that comes after disconnecting doesn’t bring the connection back', async () => {
  const b = B.newestEncrypted()!;
  s3.setS3Fetch(async (input, init) => {
    s3.disconnectS3();
    return fetch(input, init);
  });
  await s3.syncToS3(b, () => undefined, true);
  s3.setS3Fetch(null);
  assert.equal(s3.s3Status().connected, false);
  assert.equal(S.getMeta('s3'), undefined);
});

test('a backup over 30 MB, whose time limit depends on its size, goes there and comes back', async () => {
  // random, so it doesn't get smaller when packed
  D.db.exec('CREATE TABLE big_test (data BLOB)');
  D.run('INSERT INTO big_test (data) VALUES (?)', crypto.randomBytes(33_000_000));
  try {
    const b = B.createBackup();
    const { size } = fs.statSync(b.path);
    assert.ok(size > 30_000_000 && size % 50 !== 0, `the size must give a fraction (${size})`);
    await s3.connectS3(form);
    const name = await s3.uploadToS3(b.path);
    const back = path.join(tmp, 'back.db.enc');
    await s3.downloadFromS3(name, back);
    assert.ok(fs.readFileSync(back).equals(fs.readFileSync(b.path)));
  } finally {
    D.db.exec('DROP TABLE big_test');
  }
});

test('Canon never asked the storage to delete anything', () => {
  assert.ok(store.calls.length > 20);
  assert.deepEqual([...new Set(store.calls.map((c) => c.split(' ')[0]))].sort(), ['GET', 'PUT']);
});
