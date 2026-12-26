// Helpers shared by the REST route modules.
import express from 'express';
import { z } from 'zod';
import type { NextFunction, Request, Response } from 'express';
import { toCsv } from '../../shared/reports.ts';
import type { DownloadFile } from '../repo/downloads.ts';

/**
 * The API's routers. The sign-in gate decides from the path (module, congregation wall, part switched off), so a path
 * must reach a route in one spelling only: `/services/1/Record` or `/reports/offerings/` is not found, instead of
 * matching the route while the gate reads it as something else.
 */
export const apiRouter = () => express.Router({ caseSensitive: true, strict: true });
/**
 * For the same reason, a letter, digit or -._~ written as %XX is refused (`/services/%31` is `/services/1` to a route,
 * but not to the gate). No browser or client encodes those; %20, %2F and the like are left alone.
 */
const ENCODED_PLAIN = /%(3[0-9]|[46][1-9a-f]|[57][0-9a]|4f|6f|2d|2e|5f|7e)/i;
/** Something that reads as a number but isn't written as an id is (2.0, 0x2, 1e2, +2): refused before the gate sees it. */
const oddNumber = (part: string) => {
  let p = part;
  try {
    p = decodeURIComponent(part);
  } catch { /* the router answers a badly encoded address */ }
  return p !== '' && !/^\d+$/.test(p) && !Number.isNaN(Number(p));
};
export function onePathSpelling(req: Request, res: Response, next: NextFunction) {
  if (ENCODED_PLAIN.test(req.path) || req.path.split('/').some(oddNumber)) return res.status(400).json({ error: 'Bad address' });
  next();
}

export type Handler = (req: Request, res: Response) => unknown;
/** Send a CSV download (with a BOM so Excel reads Chinese correctly). */
export function sendCsv(res: Response, filename: string, rows: (string | number | null | undefined)[][]) {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Cache-Control', 'no-store');
  res.send(toCsv(rows));
}
/** Wrap a handler: async errors go to the error middleware, return values are sent as JSON. */
export const h = (fn: Handler) => async (req: Request, res: Response, next: NextFunction) => {
  try {
    const out = await fn(req, res);
    if (!res.headersSent) res.json(out ?? { ok: true });
  } catch (e) {
    next(e);
  }
};
/** A "too many" error (429) that says how many seconds to wait: the answer carries it as Retry-After (0.19.9 review). */
export const tooMany = (message: string, retryAfter: number) => Object.assign(new Error(message), { status: 429, retry_after: Math.max(1, Math.ceil(retryAfter)) });
/** A route's numeric id parameter: plain digits only, as the gate reads it (Number() also takes 0x1, 1e2 and ' 1'). */
export const id = (req: Request, name = 'id') => {
  const v = String(req.params[name] ?? '');
  const n = /^[1-9]\d{0,14}$/.test(v) ? Number(v) : 0;
  if (!n) throw Object.assign(new Error(`Bad ${name}`), { status: 400 });
  return n;
};
/** Record numbers in a query, "1,2,3". Too many is refused, never cut short: the screens ask in smaller lots. */
export const MAX_IDS = 500;
export const idList = (v: unknown) => {
  const ids = [...new Set((str(v) ?? '').split(',').map(Number).filter((n) => Number.isInteger(n) && n > 0))];
  if (ids.length > MAX_IDS) throw Object.assign(new Error(`Up to ${MAX_IDS} at a time.`), { status: 400 });
  return ids;
};
export const IdsInput = z.object({ ids: z.array(z.number().int().positive()).max(MAX_IDS) });
export const str = (v: unknown) => (typeof v === 'string' && v ? v : undefined);
/** Send a built file as a download. */
export function sendFile(res: Response, f: DownloadFile) {
  res.setHeader('Content-Type', f.mime);
  res.setHeader('Content-Disposition', `attachment; filename="${f.name}"`);
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.send(f.body);
}
