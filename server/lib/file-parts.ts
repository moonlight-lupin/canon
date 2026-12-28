// Files that arrive as base64 text in tool calls (0.26.0), whole or in parts: an AI app can put about 64 KB into one
// call. Unfinished parts are kept in memory, not in the database: they never reach a backup, and a restart of Canon
// only means sending the file again. An upload belongs to its owner (who, for what) and is over after an hour. Errors
// never repeat what was sent.
import crypto from 'node:crypto';
import { BadRequest } from './table.ts';

/** The largest file, and the most one person's unfinished uploads may hold together. */
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_PARTS = 1000;
/** Unfinished uploads one person may have at a time. */
export const MAX_UNFINISHED = 10;
const KEPT_MS = 3600_000;

interface Upload {
  owner: string;
  user: number | null;
  sha256: string;
  parts: number;
  /** the base64 text of each part that is in */
  got: Map<number, string>;
  expires: number;
  /** once complete: what was answered, for the last part sent again */
  answer?: unknown;
}
const uploads = new Map<string, Upload>();

export interface FilePart {
  /** what the file is for (tool, song …), with the user: an upload_id is good for nothing else */
  owner: string;
  user?: number | null;
  /** of the whole file */
  sha256: string;
  content: string;
  part?: number;
  parts?: number;
  upload_id?: string;
}
export interface Taken {
  /** the whole file, checked, when everything is in */
  data?: Buffer;
  /** the file was complete before: what finishUpload() was given */
  answer?: unknown;
  upload_id?: string;
  missing: number[];
  expires_at?: string;
}

const tooBig = () => Object.assign(new Error('The file is larger than 10 MB. Nothing was saved.'), { status: 413 });
const decoded = (chars: number) => Math.floor((chars * 3) / 4);
const held = (u: Upload) => [...u.got.values()].reduce((n, t) => n + t.length, 0);

function base64Text(content: string): string {
  const t = content.replace(/\s+/g, '');
  if (!t) throw new BadRequest('content is empty: give the file as base64 text.');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(t)) throw new BadRequest('content isn’t base64 text. Nothing was saved: encode the file as base64 and send it again.');
  return t;
}

/** The file from its texts: one text cut anywhere, or pieces of the file each encoded by itself (= signs before the end). */
function joined(texts: string[], sha256: string): Buffer {
  const apart = texts.slice(0, -1).some((t) => t.endsWith('='));
  const data = apart ? Buffer.concat(texts.map((t) => Buffer.from(t, 'base64'))) : Buffer.from(texts.join(''), 'base64');
  if (data.length > MAX_FILE_BYTES) throw tooBig();
  const is = crypto.createHash('sha256').update(data).digest('hex');
  if (is !== sha256) throw new BadRequest(`The file that arrived differs from the one described: ${data.length} bytes with sha256 ${is} arrived. Nothing was saved. Check sha256 (of the file itself, not of its base64 text) and send ${texts.length > 1 ? 'every part' : 'it'} again.`);
  return data;
}

/** Take a file, or a part of one. Its `data` comes with the last part, once the whole matches its sha256. */
export function takeFile(p: FilePart, now = Date.now()): Taken {
  pruneParts(now);
  const sha256 = p.sha256.trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(sha256)) throw new BadRequest('sha256 is 64 letters and digits (0-9, a-f): the SHA-256 of the whole file.');
  if ((p.part === undefined) !== (p.parts === undefined)) throw new BadRequest('Give part and parts together, e.g. "part": 1, "parts": 3 — or neither for a file sent whole.');
  const { part = 1, parts = 1 } = p;
  if (part > parts) throw new BadRequest(`There is no part ${part} of ${parts}.`);
  const text = base64Text(p.content);
  if (parts === 1) {
    if (decoded(text.replace(/=+$/, '').length) > MAX_FILE_BYTES) throw tooBig();
    return { data: joined([text], sha256), missing: [] };
  }

  const user = p.user ?? null;
  const same = (u: Upload | undefined) => !!u && u.owner === p.owner && u.user === user && u.sha256 === sha256 && u.parts === parts;
  let id = p.upload_id;
  if (id) {
    if (!same(uploads.get(id))) throw new BadRequest('This upload_id has expired or isn’t for this file, song and tool. Nothing was saved: send the file again from part 1, without upload_id.');
  } else {
    if (part !== 1) throw new BadRequest('Send part 1 first, then the other parts with the upload_id it answers.');
    // part 1 sent again because its answer was lost
    id = [...uploads].find(([, u]) => same(u) && u.answer === undefined)?.[0];
  }
  const known = id ? uploads.get(id) : undefined;
  if (known?.answer !== undefined) return { answer: known.answer, missing: [] };

  const mine = [...uploads.values()].filter((u) => u.user === user && u !== known && u.answer === undefined);
  const wait = 'Finish one, or wait: an unfinished upload is dropped an hour after it began.';
  if (!known && mine.length >= MAX_UNFINISHED) throw Object.assign(new Error(`You have ${MAX_UNFINISHED} unfinished uploads. ${wait}`), { status: 409 });
  const size = text.length + (known ? held(known) - (known.got.get(part)?.length ?? 0) : 0);
  if (decoded(size) > MAX_FILE_BYTES + parts * 2) {
    if (id) uploads.delete(id);
    throw tooBig();
  }
  if (decoded(size + mine.reduce((n, u) => n + held(u), 0)) > MAX_FILE_BYTES + parts * 2) throw Object.assign(new Error(`Your unfinished uploads would hold more than 10 MB together. ${wait}`), { status: 409 });

  const u: Upload = known ?? { owner: p.owner, user, sha256, parts, got: new Map(), expires: now + KEPT_MS };
  id ??= crypto.randomBytes(18).toString('base64url');
  uploads.set(id, u);
  u.got.set(part, text);
  const missing = Array.from({ length: parts }, (_, i) => i + 1).filter((n) => !u.got.has(n));
  if (missing.length) return { upload_id: id, missing, expires_at: new Date(u.expires).toISOString() };
  // complete, or wrong: either way the parts are done with
  uploads.delete(id);
  return { data: joined(Array.from({ length: parts }, (_, i) => u.got.get(i + 1)!), sha256), upload_id: id, missing };
}

/** What a complete upload was answered, so that its last part sent again is harmless. Until the hour is over. */
export function finishUpload(id: string, p: FilePart, answer: unknown, now = Date.now()) {
  uploads.set(id, { owner: p.owner, user: p.user ?? null, sha256: p.sha256.trim().toLowerCase(), parts: p.parts ?? 1, got: new Map(), expires: now + KEPT_MS, answer });
}

/** Drop the uploads that are over (with every file taken, and in the daily tidy). How many were unfinished. */
export function pruneParts(now = Date.now()): number {
  let n = 0;
  for (const [id, u] of uploads) {
    if (u.expires >= now) continue;
    uploads.delete(id);
    if (u.answer === undefined) n++;
  }
  return n;
}
