// The worker thread of lib/pdf-pages.ts: draws pages of one PDF, answers, and ends.
import { parentPort, workerData } from 'node:worker_threads';
import zlib from 'node:zlib';
import { PDFiumLibrary } from '@hyzyla/pdfium';

/** The longer side of a picture: small notes and their numbers can still be read. */
const LONG_SIDE = 2000;

const chunk = (type: string, data: Buffer) => {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(zlib.crc32(body), body.length + 4);
  return out;
};
/** A PNG of 16 greys, from one byte a pixel: enough for music, and a small file even for a scan. */
function greyPng(px: Uint8Array, w: number, h: number): Buffer {
  const row = Math.ceil(w / 2) + 1; // each row starts with its filter (0: none)
  const raw = Buffer.alloc(row * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) raw[y * row + 1 + (x >> 1)] |= Math.round(px[y * w + x] / 17) << (x & 1 ? 0 : 4);
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head[8] = 4; // bits a pixel; the rest 0: grey, deflate, no interlace
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0))]);
}

/** On a slow computer: the pages drawn by now are sent, and the rest asked for again. */
const ENOUGH_MS = 15_000;

const started = Date.now();
const { data, from, most, bytes } = workerData as { data: Uint8Array; from: number; most: number; bytes: number };
try {
  const lib = await PDFiumLibrary.init();
  const doc = await lib.loadDocument(data).catch((e: Error) => {
    throw new Error(/password/i.test(e.message) ? 'it is locked with a password' : 'it is damaged, or not a PDF');
  });
  const pages = doc.getPageCount();
  const images: Buffer[] = [];
  let size = 0;
  for (let i = from; i < pages && images.length < most && !(images.length && Date.now() - started > ENOUGH_MS); i++) {
    const page = doc.getPage(i);
    const { originalWidth, originalHeight } = page.getOriginalSize();
    const r = await page.render({ scale: LONG_SIDE / Math.max(originalWidth, originalHeight, 1), colorSpace: 'Gray' });
    page.close();
    const png = greyPng(r.data, r.width, r.height);
    if (size + png.length > bytes) break;
    size += png.length;
    images.push(png);
  }
  parentPort!.postMessage({ pages, images });
} catch (e) {
  const m = (e as Error).message;
  parentPort!.postMessage({ error: /^it is /.test(m) ? m : 'it could not be drawn' });
}
