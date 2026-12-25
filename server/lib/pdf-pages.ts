// Pages of a PDF as pictures (0.23.1), for an AI assistant to read sheet music kept as a PDF. PDFium (Chrome's PDF
// reader, as WebAssembly) draws them in a worker thread: a PDF someone uploaded can't reach outside that sandbox, can't
// hold Canon up, and one that takes too long is stopped with its thread.
import { Worker } from 'node:worker_threads';

export interface PdfPictures {
  /** how many pages the PDF has */
  pages: number;
  /** PNG pictures, from the page asked for on */
  images: Buffer[];
}

/** Why a PDF can't be drawn, in words an assistant can pass on. */
export class PdfError extends Error {}

/** One PDF at a time: each needs a sandbox of its own. */
let queue: Promise<unknown> = Promise.resolve();

/** Draw up to `most` pages of a PDF, from page `from` (0 = the first), stopping once the pictures reach `bytes` (or after a while on a slow computer). */
export function pdfPictures(data: Buffer, from: number, most: number, bytes: number, timeoutMs = 50_000): Promise<PdfPictures> {
  const mine = queue.then(() => draw(data, from, most, bytes, timeoutMs));
  queue = mine.catch(() => undefined);
  return mine;
}

function draw(data: Buffer, from: number, most: number, bytes: number, timeoutMs: number): Promise<PdfPictures> {
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL('./pdf-worker.ts', import.meta.url), { workerData: { data, from, most, bytes }, resourceLimits: { maxOldGenerationSizeMb: 256 } });
    const over = (fn: () => void) => {
      clearTimeout(timer);
      void w.terminate();
      fn();
    };
    const timer = setTimeout(() => over(() => reject(new PdfError('it took too long to draw'))), timeoutMs);
    w.once('message', (r: { pages: number; images: Uint8Array[] } | { error: string }) => over(() => {
      if ('error' in r) reject(new PdfError(r.error));
      else resolve({ pages: r.pages, images: r.images.map((i) => Buffer.from(i.buffer, i.byteOffset, i.byteLength)) });
    }));
    w.once('error', () => over(() => reject(new PdfError('it could not be drawn'))));
    w.once('exit', () => over(() => reject(new PdfError('it could not be drawn'))));
  });
}
