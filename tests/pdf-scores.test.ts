// 0.23.1: sheet music kept as a PDF comes to an AI assistant as pictures, a page at a time. Fictional music.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import { musicPdf } from './fixtures/pdf.ts';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'canon-pdf-'));
process.env.CANON_DB = path.join(tmp, 'canon.db');
const { seed } = await import('../server/seed/index.ts');
await seed();
const D = await import('../server/db.ts');
const lib = await import('../server/repo/library.ts');
const sc = await import('../server/repo/scores.ts');
const { SCORE_TOOLS } = await import('../server/mcp-tools/scores.ts');
const { toolResult } = await import('../server/mcp.ts');
const { pdfPictures } = await import('../server/lib/pdf-pages.ts');
const { imageSize } = await import('../server/lib/image.ts');
after(() => {
  D.closeDb();
  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
});

type Json = any;
const tool = SCORE_TOOLS.find((t) => t.name === 'canon_sheet_music')!;
const ask = async (args: object) => {
  const r = toolResult(await tool.handler({ pictures: true, skip: 0, ...args }, { base: '', levels: { library: 'read' } } as never)) as Json;
  assert.ok(!r.isError, r.content[0].text);
  return { data: JSON.parse(r.content[0].text).data, pictures: r.content.slice(1) as { type: string; mimeType: string; data: string }[] };
};
const newSong = (title: string) => lib.songs.insert({ title: { en: title }, stanzas: [], category: 'hymn', public_domain: true, tags: [], refrain_after_each: false } as never).id as number;
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40, 2)]);
const add = (id: number, name: string, data: Buffer) => sc.addScore(id, { name, mime: '', data }).at(-1)!.id;

test('a page is drawn large and legible: a real PNG with dark music on a light page', async () => {
  const { pages, images } = await pdfPictures(musicPdf(2), 0, 6, 8e6);
  assert.deepEqual([pages, images.length], [2, 2]);
  const { w, h } = imageSize(images[0])!;
  assert.ok(h >= 1999 && h <= 2001 && w > 1400 && w < 1420, `${w}×${h}`);
  assert.ok(images[0].length < 200_000);
  // read back by another program: some of it is black, most of it is white
  const px = new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><image width="${w}" height="${h}" href="data:image/png;base64,${images[0].toString('base64')}"/></svg>`).render().pixels;
  let dark = 0;
  let light = 0;
  for (let i = 0; i < px.length; i += 4) px[i + 3] && px[i] < 60 ? dark++ : px[i] > 240 && light++;
  assert.ok(dark > 5000 && light > w * h * 0.8, `${dark} dark, ${light} light`);
  if (process.env.SHOW) fs.writeFileSync(process.env.SHOW, images[0]);
});

test('scans and PDF pages come together, six at a time, in order; next_skip gives the rest', async () => {
  const song = newSong('A Hymn In Many Pages');
  const scan = add(song, 'cover.png', PNG);
  const pdf = add(song, 'organ.pdf', musicPdf(8));
  const last = add(song, 'back.png', PNG);
  const a = await ask({ song_id: song });
  assert.equal(a.pictures.length, 6);
  assert.deepEqual(a.pictures.map((p) => p.mimeType), Array(6).fill('image/png'));
  assert.deepEqual(a.data.pictures.map((p: Json) => [p.picture, p.id, p.pdf_page]), [[1, scan, undefined], ...[1, 2, 3, 4, 5].map((n) => [n + 1, pdf, n])]);
  assert.equal(a.data.next_skip, 6);
  const b = await ask({ song_id: song, skip: 6 });
  assert.deepEqual(b.data.pictures.map((p: Json) => [p.id, p.pdf_page, p.pdf_pages]), [[pdf, 6, 8], [pdf, 7, 8], [pdf, 8, 8], [last, undefined, undefined]]);
  assert.equal(b.data.next_skip, undefined);
  assert.deepEqual((await ask({ song_id: song, skip: 9 })).data.pictures.map((p: Json) => p.id), [last]);
  assert.equal((await ask({ song_id: song, skip: 50 })).pictures.length, 0);
});

test('a PDF that can’t be read is named, and doesn’t keep the others back', async () => {
  const song = newSong('A Hymn With A Broken File');
  const bad = add(song, 'broken.pdf', Buffer.from('%PDF-1.4\nnot a real one'));
  const good = add(song, 'good.pdf', musicPdf(1));
  const r = await ask({ song_id: song });
  assert.deepEqual(r.data.pictures.map((p: Json) => p.id), [good]);
  assert.deepEqual(r.data.not_sent, [{ id: bad, why: 'a PDF: it is damaged, or not a PDF' }]);
});

test('one that takes too long is stopped, and Canon draws the next', async () => {
  await assert.rejects(pdfPictures(musicPdf(1), 0, 1, 8e6, 1), /too long/);
  assert.equal((await pdfPictures(musicPdf(1), 0, 1, 8e6)).images.length, 1);
});

test('odd page sizes stay within the picture’s limits', async () => {
  for (const size of [[14400, 100], [3, 3]]) {
    const { w, h } = imageSize((await pdfPictures(musicPdf(1, size), 0, 1, 8e6)).images[0])!;
    assert.ok(Math.max(w, h) <= 2001, `${w}×${h}`);
  }
});
