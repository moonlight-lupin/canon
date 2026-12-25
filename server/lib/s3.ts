// Backups to S3-type storage (0.23.0): AWS S3, Cloudflare R2, Backblaze B2, DigitalOcean Spaces, or a church's own
// server (e.g. MinIO). Beside Google Drive (lib/gdrive.ts): a church can use either or both.
// - Only backups of an encrypted Canon are sent, as they are: the recovery key opens them wherever they are kept.
// - Canon only ever adds copies. It never deletes one, so a storage key without that right is enough, and whoever takes
//   over Canon's computer can't delete the copies with it; the storage's own rule removes old ones.
// - Requests are signed here (AWS Signature Version 4): the secret key itself is never sent.
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { config } from '../config.ts';
import { deleteMeta, getMeta, setMeta } from '../repo/settings.ts';
import { isBackupV2, isPackage } from './backup-file.ts';
import { currentFieldKey, openField, sealField } from './secret-field.ts';

const META = 's3';

export interface S3Config {
  /** https://… of the storage, without the bucket */
  endpoint: string;
  region: string;
  bucket: string;
  /** the folder in the bucket ('' = none) */
  folder: string;
  access_key_id: string;
  /** sealed with this Canon's keys (lib/secret-field.ts) */
  secret: string;
  connected_at: string;
  /** the newest local backup sent, so one is not sent twice */
  uploaded?: string;
  last?: { at: string; ok: boolean; file?: string; error?: string; since?: string; count?: number };
  /** the last time a copy was fetched and opened to check it */
  tested?: { at: string; ok: boolean; file?: string; error?: string };
}

export class S3Error extends Error {
  status = 400;
}

/** For tests. */
let http: typeof fetch = (input, init) => fetch(input, init);
export const setS3Fetch = (f: typeof fetch | null) => {
  http = f ?? ((input, init) => fetch(input, init));
};

export function s3Config(): S3Config | null {
  try {
    return JSON.parse(getMeta(META) ?? 'null') as S3Config | null;
  } catch {
    return null;
  }
}
/** Note something about the storage — unless it was disconnected, or changed for another, in the meantime. */
function note(c: S3Config, patch: Partial<S3Config>) {
  const now = s3Config();
  if (now && now.connected_at === c.connected_at) setMeta(META, JSON.stringify({ ...now, ...patch }));
}

/** What Settings → Backups shows (never the secret key). */
export function s3Status() {
  const c = s3Config();
  return {
    connected: !!c,
    endpoint: c?.endpoint ?? '',
    region: c?.region ?? '',
    bucket: c?.bucket ?? '',
    folder: c?.folder ?? '',
    access_key_id: c?.access_key_id ?? '',
    connected_at: c?.connected_at ?? null,
    last: c?.last ?? null,
    tested: c?.tested ?? null,
  };
}

/** Sending to the storage is failing (since when, how many times in a row, why), or null. */
export function s3Failure(): { at: string; since: string; count: number; error: string } | null {
  const l = s3Config()?.last;
  return l && !l.ok ? { at: l.at, since: l.since ?? l.at, count: l.count ?? 1, error: l.error ?? '' } : null;
}

// ---------------------------------------------------------------- what an administrator enters

/** This computer or the church's own network: plain http is allowed there (a NAS with MinIO). */
function ownNetwork(host: string): boolean {
  const h = host.replace(/^\[|\]$/g, '').toLowerCase();
  if (net.isIPv4(h)) return /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h);
  if (net.isIPv6(h)) return h === '::1' || /^f[cd]/.test(h);
  // a computer's plain name (also another container of the same Docker network), or a name on the local network
  return !h.includes('.') || /\.(local|lan|home\.arpa|internal)$/.test(h);
}

/** The region in a provider's address, when it says one. */
function regionOf(host: string): string {
  const m = /^s3[.-]([a-z0-9-]+)\.(?:amazonaws\.com|backblazeb2\.com)$/.exec(host);
  if (m) return m[1];
  return host.endsWith('.r2.cloudflarestorage.com') ? 'auto' : 'us-east-1';
}

export interface S3Input { endpoint: string; region: string; bucket: string; folder: string; access_key_id: string; secret_access_key: string }

/** Read what was entered, forgiving the ways providers show their addresses; says plainly what is wrong. */
export function parseS3(b: S3Input): Omit<S3Config, 'secret' | 'connected_at'> {
  const bucket = b.bucket.trim();
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{1,62}$/.test(bucket)) throw new S3Error('Enter the bucket’s name only, e.g. church-backups (letters, digits, dots and dashes).');
  const folder = b.folder.trim().replace(/^\/+|\/+$/g, '');
  if (folder && !folder.split('/').every((p) => /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(p))) throw new S3Error('The folder may have letters, digits, dots, dashes and underscores, e.g. canon.');
  const given = b.region.trim();
  if (given && !/^[A-Za-z0-9-]{2,40}$/.test(given)) throw new S3Error('The region looks wrong. It is a short code such as eu-west-1.');
  const raw = b.endpoint.trim();
  if (!raw && !given) throw new S3Error('Enter the storage’s address. For AWS, the region is enough.');
  let u: URL;
  try {
    u = new URL(!raw ? `https://s3.${given}.amazonaws.com` : /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    throw new S3Error('The storage’s address isn’t a web address. It looks like https://s3.eu-west-1.amazonaws.com.');
  }
  if (u.username || u.password) throw new S3Error('Enter the address without a name or password in it.');
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && ownNetwork(u.hostname))) throw new S3Error('The storage’s address must start with https:// (http:// only for a server on the church’s own network).');
  // some providers show the address with the bucket at its end, or in front
  if ((u.pathname.replace(/^\/|\/$/g, '') || bucket) !== bucket || u.search || u.hash) throw new S3Error('Enter the storage’s address without a path: the bucket and the folder have boxes of their own.');
  let host = u.host;
  if (host.startsWith(`${bucket.toLowerCase()}.`) && /\.(amazonaws\.com|backblazeb2\.com|digitaloceanspaces\.com|r2\.cloudflarestorage\.com)$/.test(host)) host = host.slice(bucket.length + 1);
  const access_key_id = b.access_key_id.trim();
  if (!/^[\x21-\x7e]{3,128}$/.test(access_key_id) || /[/,]/.test(access_key_id)) throw new S3Error('The access key ID looks wrong. Copy it again from the storage’s key page.');
  return { endpoint: `${u.protocol}//${host}`, region: given || regionOf(host), bucket, folder, access_key_id };
}

/** A test copy of the church's data (CANON_TEST_COPY=1) leaves the church's storage alone: nothing read or sent. */
function leaveS3Alone() {
  if (config.testCopy) throw new S3Error('This is a test copy of Canon: the backup storage is left alone.');
}

/** Connect: the storage has to answer with this key before anything is kept. */
export async function connectS3(b: S3Input): Promise<void> {
  leaveS3Alone();
  const cur = s3Config();
  const parsed = parseS3(b);
  const typed = b.secret_access_key.trim();
  if (typed && !/^[\x21-\x7e]{8,256}$/.test(typed)) throw new S3Error('The secret access key looks wrong. Copy it again from the storage’s key page.');
  // changing something else keeps the secret key there is, but it is only ever used where it was entered for
  const same = !!cur && cur.access_key_id === parsed.access_key_id && cur.endpoint === parsed.endpoint;
  if (!typed && !same) throw new S3Error('Enter the secret access key.');
  const next: S3Config = { ...parsed, secret: typed ? sealField(typed, currentFieldKey()) : cur!.secret, connected_at: new Date().toISOString() };
  await listFrom(next);
  setMeta(META, JSON.stringify(next));
}

/** Stop using the storage: Canon forgets the key; the copies there stay. */
export const disconnectS3 = () => deleteMeta(META);

// ---------------------------------------------------------------- signed requests

const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
const hmac = (key: crypto.BinaryLike, s: string) => crypto.createHmac('sha256', key).update(s).digest();
const enc = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
/** A query in the order signing needs (names here are all different). */
const canonicalQuery = (q: Record<string, string>) => Object.entries(q).map(([k, v]) => [enc(k), enc(v)]).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join('&');

/** The headers that sign a request (AWS Signature Version 4); `payload` is the body's SHA-256. */
export function signedHeaders(
  t: { host: string; region: string; access_key_id: string; secret: string },
  method: string, urlPath: string, query: Record<string, string> = {}, payload = sha256(''), now = new Date(),
): Record<string, string> {
  const at = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const day = at.slice(0, 8);
  const signed = 'host;x-amz-content-sha256;x-amz-date';
  const canonical = [method, urlPath, canonicalQuery(query), `host:${t.host}\nx-amz-content-sha256:${payload}\nx-amz-date:${at}\n`, signed, payload].join('\n');
  const scope = `${day}/${t.region}/s3/aws4_request`;
  const key = [day, t.region, 's3', 'aws4_request'].reduce<crypto.BinaryLike>((k, s) => hmac(k, s), `AWS4${t.secret}`);
  const signature = hmac(key, ['AWS4-HMAC-SHA256', at, scope, sha256(canonical)].join('\n')).toString('hex');
  return {
    'x-amz-date': at,
    'x-amz-content-sha256': payload,
    authorization: `AWS4-HMAC-SHA256 Credential=${t.access_key_id}/${scope}, SignedHeaders=${signed}, Signature=${signature}`,
  };
}

interface Call { key?: string; query?: Record<string, string>; file?: { path: string; sha256: string }; timeoutMs?: number }

async function call(c: S3Config, method: 'GET' | 'PUT', o: Call): Promise<Response> {
  leaveS3Alone();
  let secret: string;
  try {
    secret = openField(c.secret, currentFieldKey());
  } catch {
    throw new S3Error('The storage’s secret key can’t be read with this Canon’s keys any more. Press Change and enter it again.');
  }
  const urlPath = `/${[c.bucket, ...(o.key ? o.key.split('/') : [])].map(enc).join('/')}`;
  const headers = signedHeaders({ host: new URL(c.endpoint).host, region: c.region, access_key_id: c.access_key_id, secret }, method, urlPath, o.query, o.file?.sha256);
  let r: Response;
  try {
    r = await http(`${c.endpoint}${urlPath}${o.query ? `?${canonicalQuery(o.query)}` : ''}`, {
      method,
      headers: o.file ? { ...headers, 'content-type': 'application/octet-stream' } : headers,
      // read from the disk as it is sent, not whole into memory
      ...(o.file ? { body: await fs.openAsBlob(o.file.path) } : {}),
      // a signed request goes to the address entered, and nowhere else
      redirect: 'manual',
      signal: AbortSignal.timeout(o.timeoutMs ?? 60_000),
    });
  } catch (e) {
    throw new S3Error(noAnswer(c, e as Error));
  }
  if (!r.ok) throw new S3Error(problem(c, r.status, await r.text().catch(() => '')));
  return r;
}

function noAnswer(c: S3Config, e: Error): string {
  const host = new URL(c.endpoint).host;
  const cause = (e.cause ?? {}) as { code?: string; message?: string };
  if (e.name === 'TimeoutError') return `The storage at ${host} took too long. Canon tries again by itself.`;
  if (cause.code === 'ENOTFOUND') return `There is no storage at ${host}. Check the address, and this computer’s internet connection.`;
  if (/CERT|SELF_SIGNED|TLS|SSL/i.test(cause.code ?? '')) return `The storage at ${host} has a certificate this computer doesn’t trust (${cause.code}).`;
  return `Canon could not reach the storage at ${host} (${cause.code || cause.message || e.message}).`;
}

function problem(c: S3Config, status: number, body: string): string {
  const code = /<Code>([\w.-]{1,80})<\/Code>/.exec(body)?.[1] ?? '';
  const region = /<Region>([\w-]{1,40})<\/Region>/.exec(body)?.[1];
  if (code === 'InvalidAccessKeyId' || code === 'SignatureDoesNotMatch') return 'The storage does not accept this key. Check the access key ID and the secret access key (and the region).';
  if (code === 'NoSuchBucket') return `There is no bucket called ${c.bucket} at this address. Make it there first, or check its name and the region.`;
  if (code === 'NoSuchKey') return 'That backup is no longer in the storage.';
  if (code === 'RequestTimeTooSkewed') return 'The storage refused Canon because this computer’s clock is wrong. Set the date and time right.';
  if (code === 'EntityTooLarge') return 'The backup is larger than the storage takes in one file.';
  if (code === 'AuthorizationHeaderMalformed' || code === 'PermanentRedirect' || (status >= 300 && status < 400)) return `The bucket is in another region or at another address${region ? `: enter ${region} as the region` : ''}.`;
  if (status === 401 || status === 403) return `The storage does not let this key do that${code ? ` (${code})` : ''}. It needs to list the bucket, and to read and write files in it; it doesn’t need to delete.`;
  return `The storage answered with an error (${status}${code ? ` ${code}` : ''}). Canon tries again by itself.`;
}

// ---------------------------------------------------------------- the copies

/** A copy in the bucket is named after the backup and what is in it: two Canons sharing a folder never replace each other's. */
const COPY_RE = /^canon-\d{4}-\d{2}-\d{2}-\d{4}(-\d+)?-[0-9a-f]{8}\.db\.enc$/;
/** Also a backup someone put there by hand, under the name it has in the backup folder. */
const BACKUP_RE = /^canon-\d{4}-\d{2}-\d{2}-\d{4}(-\d+|-upload\d*)?\.db\.enc$/;
const isCopy = (name: string) => COPY_RE.test(name) || BACKUP_RE.test(name);
const inFolder = (c: S3Config, name: string) => (c.folder ? `${c.folder}/${name}` : name);
/** One file sent in one request: what every S3-type storage takes. */
const MOST = 5 * 1024 ** 3;
/** Time for a large file on a slow line: ten minutes, or 50 KB a second. Whole milliseconds: Node refuses a fraction. */
const patience = (bytes: number) => Math.min(Math.max(600_000, Math.ceil(bytes / 50)), 24 * 3600_000);

export interface S3File { name: string; size: number; created: string }
const unxml = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

async function listFrom(c: S3Config): Promise<S3File[]> {
  const prefix = inFolder(c, 'canon-');
  const out: S3File[] = [];
  let next: string | undefined;
  for (let page = 0; page < 500; page++) {
    const xml = await (await call(c, 'GET', { query: { 'list-type': '2', prefix, ...(next ? { 'continuation-token': next } : {}) } })).text();
    if (!/<ListBucketResult[\s>]/.test(xml)) throw new S3Error('What answers at this address isn’t S3-type storage. Check the address.');
    for (const [, item] of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
      const name = unxml(/<Key>([^<]+)<\/Key>/.exec(item)?.[1] ?? '').slice(inFolder(c, '').length);
      const created = new Date(/<LastModified>([^<]+)<\/LastModified>/.exec(item)?.[1] ?? 0);
      if (isCopy(name) && !Number.isNaN(created.getTime())) out.push({ name, size: Number(/<Size>(\d+)<\/Size>/.exec(item)?.[1] ?? 0), created: created.toISOString() });
    }
    const token = /<IsTruncated>true<\/IsTruncated>/.test(xml) ? /<NextContinuationToken>([^<]+)<\/NextContinuationToken>/.exec(xml)?.[1] : undefined;
    if (!token) return out.sort((a, b) => b.created.localeCompare(a.created) || b.name.localeCompare(a.name));
    next = unxml(token);
  }
  // the listing starts with the oldest: stopping early would hide the newest copies
  throw new S3Error('There are too many files in this folder of the bucket to list. Set a rule in the storage that removes old ones.');
}

const connected = (): S3Config => {
  const c = s3Config();
  if (!c) throw new S3Error('The backup storage is not connected.');
  return c;
};

/** The backups in the storage, newest first. */
export async function listS3Backups(): Promise<S3File[]> {
  leaveS3Alone();
  return listFrom(connected());
}

async function fileHash(file: string): Promise<string> {
  const h = crypto.createHash('sha256');
  for await (const piece of fs.createReadStream(file)) h.update(piece as Buffer);
  return h.digest('hex');
}

/** Send one backup. The storage checks what arrived against its SHA-256 before it keeps it. */
export async function uploadToS3(file: string, c = connected()): Promise<string> {
  leaveS3Alone();
  if (!isBackupV2(file) && !isPackage(file)) throw new S3Error('Canon only sends backups of an encrypted Canon to the storage. Press Encrypt now first (Settings → Security & privacy).');
  const { size } = fs.statSync(file);
  if (size > MOST) throw new S3Error('The backup is over 5 GB, more than this kind of storage takes in one file.');
  const sum = await fileHash(file);
  const name = `${path.basename(file).slice(0, -'.db.enc'.length)}-${sum.slice(0, 8)}.db.enc`;
  await (await call(c, 'PUT', { key: inFolder(c, name), file: { path: file, sha256: sum }, timeoutMs: patience(size) })).arrayBuffer();
  return name;
}

/** Fetch a copy into a file on this computer, whole or not at all. */
export async function downloadFromS3(name: string, to: string): Promise<void> {
  if (!isCopy(name)) throw new S3Error('That file is not a Canon backup.');
  const c = connected();
  const size = (await listFrom(c)).find((f) => f.name === name)?.size;
  if (size === undefined) throw new S3Error('That backup is no longer in the storage.');
  const r = await call(c, 'GET', { key: inFolder(c, name), timeoutMs: patience(size) });
  let got = 0;
  const counted = new Transform({
    transform(piece: Buffer, _enc, done) {
      got += piece.length;
      // never more than was listed: a storage that goes on sending can't fill the disk
      if (got > size) done(new S3Error('The storage sent more than the backup’s size.'));
      else done(null, piece);
    },
  });
  try {
    if (!r.body) throw new S3Error('The storage sent an empty answer.');
    await pipeline(Readable.fromWeb(r.body as Parameters<typeof Readable.fromWeb>[0]), counted, fs.createWriteStream(to));
    if (got !== size) throw new S3Error('The storage broke off while sending the backup. Try again.');
    if (!isBackupV2(to) && !isPackage(to)) throw new S3Error('That file is not a Canon backup.');
  } catch (e) {
    fs.rmSync(to, { force: true });
    if (e instanceof S3Error) throw e;
    const x = e as NodeJS.ErrnoException;
    throw new S3Error(x.code === 'ENOSPC' ? 'The disk is full: the backup could not be copied to this computer.'
      : x.syscall && ['open', 'write', 'close'].includes(x.syscall) ? `The backup could not be written on this computer (${x.code}).`
        : 'The storage broke off while sending the backup. Try again.');
  }
}

/** Note how testing a restore went. */
export function noteS3Test(r: { ok: boolean; file?: string; error?: string }) {
  const c = s3Config();
  if (c) note(c, { tested: { at: new Date().toISOString(), ...r } });
}

/** One at a time: a backup made by hand while the schedule is sending waits its turn, then finds it sent. */
let queue: Promise<void> = Promise.resolve();

/**
 * After a backup (Back up now, the schedule, or `npm run backup` noticed later): send the newest one if it hasn't been
 * (`again`: even so). Never throws: the result is recorded for Settings → Backups and the log.
 */
export function syncToS3(newest: { name: string; path: string } | null, log: (s: string) => void = console.log, again = false): Promise<void> {
  queue = queue.then(() => send(newest, log, again)).catch((e) => log(`backup: the result of sending could not be recorded — ${(e as Error).message}`));
  return queue;
}
async function send(newest: { name: string; path: string } | null, log: (s: string) => void, again: boolean) {
  const c = s3Config();
  if (config.testCopy || !c || !newest || (c.uploaded === newest.name && !again)) return;
  try {
    // one made before Canon was encrypted isn't sent (the card in Settings says why)
    if (!isBackupV2(newest.path) && !isPackage(newest.path)) return;
    const file = await uploadToS3(newest.path, c);
    note(c, { uploaded: newest.name, last: { at: new Date().toISOString(), ok: true, file } });
    log(`backup: sent ${file} to the storage (${c.bucket})`);
  } catch (e) {
    const error = (e as Error).message;
    const at = new Date().toISOString();
    const was = s3Failure();
    note(c, { last: { at, ok: false, file: newest.name, error, since: was?.since ?? at, count: (was?.count ?? 0) + 1 } });
    log(`backup: could not send ${newest.name} to the storage — ${error}`);
  }
}
