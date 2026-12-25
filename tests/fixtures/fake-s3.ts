// A stand-in for S3-type storage: a real HTTP server on this computer that checks every signature with code of its own
// (AWS Signature Version 4, header form), keeps the files in memory, and refuses to delete, as a key without that right.
import crypto from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';

export const KEY = { id: 'FAKEKEYID0001', secret: 'fake/secret+key-for-tests-only' };
export const BUCKET = 'church-backups';

export interface FakeS3 {
  url: string;
  files: Map<string, { data: Buffer; at: Date }>;
  /** every request as "METHOD /path" */
  calls: string[];
  /** how many keys one page of a listing has */
  page: number;
  /** answer the next requests with this instead (null: as usual) */
  fail: { status: number; body: string; headers?: Record<string, string> } | null;
  /** send only half of a file, then hang up */
  breakOff: boolean;
  close(): Promise<void>;
}

const hash = (b: Buffer | string) => crypto.createHash('sha256').update(b).digest('hex');
const mac = (k: crypto.BinaryLike, s: string) => crypto.createHmac('sha256', k).update(s).digest();
const xml = (code: string) => `<?xml version="1.0" encoding="UTF-8"?>\n<Error><Code>${code}</Code><Message>no</Message></Error>`;

/** The error code for a request that isn't signed as it should be, or null. */
function refused(req: http.IncomingMessage, body: Buffer, region: string): string | null {
  const m = /^AWS4-HMAC-SHA256 Credential=([^/]+)\/(\d{8})\/([^/]+)\/s3\/aws4_request, ?SignedHeaders=([^,]+), ?Signature=([0-9a-f]{64})$/.exec(req.headers.authorization ?? '');
  if (!m) return 'AccessDenied';
  const [, id, day, signedRegion, names, signature] = m;
  if (id !== KEY.id) return 'InvalidAccessKeyId';
  if (signedRegion !== region) return 'AuthorizationHeaderMalformed';
  const at = String(req.headers['x-amz-date']);
  const time = Date.parse(at.replace(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/, '$1-$2-$3T$4:$5:$6Z'));
  if (!at.startsWith(day) || !(Math.abs(Date.now() - time) < 15 * 60_000)) return 'RequestTimeTooSkewed';
  if (hash(body) !== req.headers['x-amz-content-sha256']) return 'XAmzContentSHA256Mismatch';
  const [p, q = ''] = req.url!.split('?');
  const canonical = [
    req.method, p, q.split('&').filter(Boolean).sort().join('&'),
    ...names.split(';').map((n) => `${n}:${String(req.headers[n]).trim()}`), '', names, req.headers['x-amz-content-sha256'],
  ].join('\n');
  let k: crypto.BinaryLike = `AWS4${KEY.secret}`;
  for (const s of [day, region, 's3', 'aws4_request']) k = mac(k, s);
  return mac(k, `AWS4-HMAC-SHA256\n${at}\n${day}/${region}/s3/aws4_request\n${hash(canonical)}`).toString('hex') === signature ? null : 'SignatureDoesNotMatch';
}

export async function fakeS3(region = 'us-east-1'): Promise<FakeS3> {
  const s: FakeS3 = { url: '', files: new Map(), calls: [], page: 1000, fail: null, breakOff: false, close: async () => undefined };
  const server = http.createServer((req, res) => {
    const pieces: Buffer[] = [];
    req.on('data', (d: Buffer) => pieces.push(d));
    req.on('end', () => {
      const body = Buffer.concat(pieces);
      const u = new URL(req.url!, 'http://x');
      s.calls.push(`${req.method} ${u.pathname}`);
      const say = (status: number, text: string | Buffer = '', headers: Record<string, string> = {}) => res.writeHead(status, headers).end(text);
      if (s.fail) return say(s.fail.status, s.fail.body, s.fail.headers);
      const no = refused(req, body, region);
      if (no === 'AuthorizationHeaderMalformed') return say(400, `<Error><Code>${no}</Code><Region>${region}</Region></Error>`);
      if (no) return say(403, xml(no));
      const [, bucket, ...rest] = decodeURIComponent(u.pathname).split('/');
      const key = rest.join('/');
      if (bucket !== BUCKET) return say(404, xml('NoSuchBucket'));
      if (req.method === 'PUT' && key) {
        s.files.set(key, { data: body, at: new Date() });
        return say(200);
      }
      if (req.method === 'GET' && !key && u.searchParams.get('list-type') === '2') {
        const all = [...s.files].filter(([k]) => k.startsWith(u.searchParams.get('prefix') ?? '')).sort(([a], [b]) => (a < b ? -1 : 1));
        const from = Number(u.searchParams.get('continuation-token')?.replace('at&', '') ?? 0);
        const more = from + s.page < all.length;
        return say(200, `<?xml version="1.0" encoding="UTF-8"?><ListBucketResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/"><Name>${BUCKET}</Name><IsTruncated>${more}</IsTruncated>${more ? `<NextContinuationToken>at&amp;${from + s.page}</NextContinuationToken>` : ''}${all.slice(from, from + s.page)
          .map(([k, f]) => `<Contents><Key>${k.replace(/&/g, '&amp;')}</Key><LastModified>${f.at.toISOString()}</LastModified><Size>${f.data.length}</Size></Contents>`).join('')}</ListBucketResult>`);
      }
      if (req.method === 'GET' && key) {
        const f = s.files.get(key);
        if (!f) return say(404, xml('NoSuchKey'));
        if (s.breakOff) {
          res.writeHead(200, { 'content-length': String(f.data.length) });
          res.write(f.data.subarray(0, f.data.length / 2), () => res.destroy());
          return;
        }
        return say(200, f.data);
      }
      say(403, xml('AccessDenied'));
    });
  });
  // a test that makes a large backup holds this process, and the server in it, for longer than the usual five seconds:
  // the connection it kept would be dropped just as the next request takes it (seen on a slow Windows machine)
  server.keepAliveTimeout = 60_000;
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  s.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  s.close = () => new Promise((r) => {
    server.closeAllConnections();
    server.close(() => r());
  });
  return s;
}
