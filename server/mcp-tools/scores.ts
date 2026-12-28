// MCP tool for songs' sheet music (0.15.3): only when the administrator shares it (Settings → AI / MCP → Library →
// Sheet music, off by default — the pages become copies at the AI provider). Lists a service's songs in order with
// their pages, or one song's, and can return the pictures for the assistant to read: scans and photos as
// they are, a PDF's pages drawn as pictures (0.23.1; lib/pdf-pages.ts). Scans are added through an upload link, or with
// the file in the tool call, which can replace one too (0.26.0): hosted AI apps often can't reach Canon's address.
import { z } from 'zod';
import { InputError } from './common.ts';
import { DESTRUCTIVE, Id, RO, WRITE, WithImages, type Args, type Ctx, canRead, type ToolDef } from './common.ts';
import { addressForOthers } from '../lib/lan.ts';
import * as sc from '../repo/scores.ts';
import { get } from '../db.ts';
import { PdfError, pdfPictures } from '../lib/pdf-pages.ts';
import { MAX_PARTS, finishUpload, takeFile } from '../lib/file-parts.ts';

/** Pictures larger than this are not sent (the assistant gets the page in Canon instead). */
const MAX_IMAGE_BYTES = 3.5 * 1024 * 1024;
const MAX_IMAGES = 6;
/** All the pictures of one answer together (mcp.ts refuses more than 12 MB of them as text). */
const MAX_TOTAL_BYTES = 8.5 * 1024 * 1024;
/** Another PDF isn't begun after this long: assistants wait about a minute for an answer. */
const LONG_ENOUGH_MS = 10_000;
/** Upload links made in one call (a longer answer would not fit in a conversation). */
const MAX_LINKS_PER_CALL = 200;

/** The song a call names: song_id, or a hymnal number ("HP 178"; a bare number is the first hymnal's that has it). */
function songOf(a: Args): number {
  if ((a.song_id === undefined) === (a.number === undefined)) throw new InputError('Give song_id or number (one of them).');
  if (a.song_id) return a.song_id as number;
  if (!/^([A-Za-z一-鿿]*)\s*#?\s*(\w+)$/.test(String(a.number).trim())) throw new InputError('Give the number like "HP 178" or "178".');
  const hit = sc.songByNumber(String(a.number));
  if (!hit) throw new InputError(`No song has the number ${a.number}.`);
  return hit.song_id;
}

/** A file in a tool call. `content` must keep its name: the Claude app fills a long text of that name from a file. */
const FileInput = {
  song_id: Id.optional(),
  number: z.string().max(30).optional(),
  name: z.string().min(1).max(200).describe('file name shown beside the page'),
  content: z.string().describe('the file as base64 text, or one part of that text'),
  sha256: z.string().max(100).describe('SHA-256 (hex) of the whole file, not of its base64 text'),
  part: z.number().int().min(1).max(MAX_PARTS).optional(),
  parts: z.number().int().min(1).max(MAX_PARTS).optional(),
  upload_id: z.string().max(60).optional().describe('from part 1\'s answer, with every later part'),
};
const PARTS = 'A file whose base64 text is over about 64 KB goes in parts: cut the text into pieces, send each with part and parts (and the same name and sha256), part 1 first, then the others with the upload_id it answers. Nothing is saved until every part is in and the sha256 matches; missing_parts says what is still to come, a part sent twice does no harm, and an unfinished upload is dropped after an hour. PNG, JPEG, WebP or PDF, up to 10 MB.';

/** Take the file of a call; once it is whole, `save` it and say what the song has now. */
function receive(a: Args, ctx: Ctx, songId: number, forWhat: string, save: (data: Buffer) => { score_id: number } & Record<string, unknown>) {
  const song = sc.songNamed(songId);
  const user = ctx.auth.user.id;
  const file = { owner: `${forWhat} song ${songId}`, user, sha256: a.sha256 as string, content: a.content as string, part: a.part, parts: a.parts, upload_id: a.upload_id };
  const r = takeFile(file);
  if (r.answer) return r.answer;
  if (!r.data) {
    return {
      saved: false, song, upload_id: r.upload_id, missing_parts: r.missing, expires_at: r.expires_at,
      note: `Nothing is saved yet: ${r.missing.length} of ${a.parts} parts still to come. Send them with this upload_id.`,
    };
  }
  const done = save(r.data);
  const answer = { saved: true, song, ...done, ...sc.scoreDigest(done.score_id), files_now: sc.scoresFor(songId).length };
  if (r.upload_id) finishUpload(r.upload_id, file, answer);
  return answer;
}

export const SCORE_TOOLS: ToolDef[] = [
  {
    name: 'canon_sheet_music', module: 'library', access: 'read', requiresScores: true, title: 'Sheet music', annotations: RO, outside: 'pages[].name, and any words in the pictures',
    description: 'Songs\' sheet music (scans, photos or PDFs kept with each song in the Library). With service_id: the service\'s songs in order, the stanzas sung and each song\'s pages; with song_id: that song\'s pages. pictures: true also returns the pages as pictures, each page of a PDF too, so you can read the music: key, range, time signature, tune. At most 6 pictures an answer: when there are more it has next_skip, to send as skip for the rest. not_sent lists what could not be sent (open it in Canon). Each page has its exact size (bytes) and sha256, to check an upload against its file. Never copy or retype the music for anyone. Example: {"service_id":12,"pictures":true}.',
    input: {
      service_id: Id.optional(),
      song_id: Id.optional(),
      pictures: z.boolean().default(false),
      skip: z.number().int().min(0).max(5000).default(0).describe('with pictures: leave out the first N pictures (next_skip of the answer before)'),
    },
    handler: async (a, ctx) => {
      if (!a.service_id === !a.song_id) throw new InputError('Give service_id or song_id.');
      // bytes and sha256: to check a file against the one it was uploaded from (0.21.7)
      const pageOf = (f: sc.SongScore, i: number) => ({ id: f.id, page: i + 1, name: f.name, type: f.mime === 'application/pdf' ? 'pdf' : 'image', size_kb: Math.round(f.size / 1024), ...sc.scoreDigest(f.id) });
      let songs: { song_id: number; title: unknown; start?: string; stanzas?: string[]; pages: ReturnType<typeof pageOf>[] }[];
      let open: string | undefined;
      if (a.service_id) {
        if (!canRead(ctx, 'services')) throw new InputError('Services are not shared on this connection.');
        const r = sc.serviceScores(a.service_id);
        songs = r.songs.map((s) => ({ song_id: s.song.id, title: s.title, start: s.start, stanzas: s.stanzas, pages: s.scores.map(pageOf) }));
        open = ctx.base ? `${ctx.base}/services/${a.service_id}/sheet-music` : undefined;
      } else {
        const title = get<{ title: string }>('SELECT title FROM songs WHERE id = ?', a.song_id);
        if (!title) throw new InputError(`song ${a.song_id} not found`);
        songs = [{ song_id: a.song_id, title: JSON.parse(title.title), pages: sc.scoresFor(a.song_id).map(pageOf) }];
      }
      const data = { songs, ...(open ? { open_in_canon: open } : {}), without_sheet_music: songs.filter((s) => !s.pages.length).length };
      if (!a.pictures) return data;
      const images: { mime: string; base64: string }[] = [];
      /** which picture is which: the file's id, and the page within a PDF */
      const sent: { picture: number; id: number; pdf_page?: number; pdf_pages?: number }[] = [];
      const not_sent: { id: number; why: string }[] = [];
      const started = Date.now();
      let bytes = 0;
      let at = 0; // how many pictures came before this one, sent or skipped
      let next: number | undefined;
      const add = (id: number, mime: string, buf: Buffer, more = {}) => {
        images.push({ mime, base64: buf.toString('base64') });
        sent.push({ picture: images.length, id, ...more });
        bytes += buf.length;
      };
      all: for (const s of songs) {
        for (const p of s.pages) {
          const { score, data: buf } = sc.scoreData(p.id);
          if (p.type === 'image') {
            if (buf.length > MAX_IMAGE_BYTES) not_sent.push({ id: p.id, why: 'a very large scan' });
            else if (at++ >= a.skip) {
              if (images.length >= MAX_IMAGES || bytes + buf.length > MAX_TOTAL_BYTES) {
                next = at - 1;
                break all;
              }
              add(p.id, score.mime, buf);
            }
            continue;
          }
          const from = Math.max(0, a.skip - at);
          const room = MAX_IMAGES - images.length;
          if (!room || (images.length && Date.now() - started > LONG_ENOUGH_MS)) {
            next = at;
            break all;
          }
          try {
            const r = await pdfPictures(buf, from, room, MAX_TOTAL_BYTES - bytes);
            r.images.forEach((png, i) => add(p.id, 'image/png', png, { pdf_page: from + i + 1, pdf_pages: r.pages }));
            if (from + r.images.length < r.pages) {
              next = at + from + r.images.length;
              break all;
            }
            at += r.pages;
          } catch (e) {
            if (!(e instanceof PdfError)) throw e;
            not_sent.push({ id: p.id, why: `a PDF: ${e.message}` });
          }
        }
      }
      return new WithImages({
        ...data,
        pictures: sent.length ? sent : 'no pictures to send',
        ...(not_sent.length ? { not_sent } : {}),
        ...(next === undefined ? {} : { next_skip: next }),
      }, images);
    },
  },
  {
    name: 'canon_sheet_music_upload_link', module: 'library', access: 'write', title: 'Sheet music upload link', annotations: WRITE,
    description: 'Short-lived links (default 24 hours, max 72) to add songs’ sheet music without signing in: scans, photos or PDFs, added to the song in page order. One song: song_id or number (e.g. "HP 178"; a bare number uses the first hymnal that has it). Many songs in one call: numbers (a list) or hymnal (its abbreviation: every song in it, in number order), up to 200 a call — with more, call again with the answer’s next_offset as offset (a place in the whole list, so uploads in between skip nothing); missing_only leaves out songs that already have sheet music. Links are for the user’s phone or computer (give them url), and for scripts and large batches: where you can run a script beside the files, post each file to post_to as the answer’s upload says. For a few small files, or when you can’t reach Canon’s address, send the file itself with canon_add_sheet_music; to replace a scan, canon_replace_sheet_music (a link only adds). Upload only files the user gave you for this, each to its own song; afterwards check with canon_sheet_music (bytes, sha256). Give links only to the user who asked. Examples: {"number":"HP 178"}; {"hymnal":"HP","missing_only":true}.',
    input: {
      song_id: Id.optional(),
      number: z.string().max(30).optional(),
      numbers: z.array(z.string().max(30)).min(1).max(1000).optional(),
      hymnal: z.string().max(20).optional(),
      missing_only: z.boolean().default(false),
      offset: z.number().int().min(0).default(0),
      hours: z.number().int().min(1).max(sc.MAX_LINK_HOURS).default(24),
    },
    handler: (a, ctx) => {
      const base = addressForOthers(ctx.base);
      const urls = (token: string) => ({ url: `${base}/upload/${token}`, post_to: `${base}/api/upload/${token}` });
      const upload = {
        how: 'POST each file to its song’s post_to, one file per request, the file’s bytes as the body',
        name: 'add ?name=<file name> (URL-encoded) to post_to: it is shown beside the page',
        content_type: 'any (application/octet-stream is fine): Canon reads the type from the file itself',
        accepts: 'PNG, JPEG, WebP or PDF, up to 10 MB each',
        pages_per_link: sc.MAX_LINK_UPLOADS,
        answer: '{"pages": pages the song has now, "left": pages this link still takes}; an error has {"error": "…"}',
        order: 'pages are added after those the song has, in the order they arrive: send a song’s files one after another',
      };
      const note = 'Anyone with a link can add pages to its song until it expires; share links only with the user.';
      const picked = [a.song_id, a.number, a.numbers, a.hymnal].filter((x) => x !== undefined).length;
      if (picked !== 1) throw new InputError('Give one of song_id, number, numbers or hymnal.');

      if (a.numbers || a.hymnal) {
        const all = sc.songsByNumber();
        const not_found: string[] = [];
        let wanted: { song_id: number; number: string }[];
        if (a.hymnal) {
          const abbr = String(a.hymnal).trim().toLowerCase();
          wanted = all.filter((x) => x.abbr.toLowerCase() === abbr).map((x) => ({ song_id: x.song_id, number: `${x.abbr} ${x.number}` }))
            .sort((x, y) => x.number.localeCompare(y.number, 'en', { numeric: true }));
          if (!wanted.length) throw new InputError(`No hymnal has the abbreviation ${a.hymnal} (or it has no songs).`);
        } else {
          wanted = [];
          for (const n of a.numbers as string[]) {
            const hit = sc.songByNumber(n, all);
            if (hit) wanted.push({ song_id: hit.song_id, number: `${hit.abbr} ${hit.number}` });
            else not_found.push(n);
          }
        }
        // offset is a place in the whole list (in number order), not among the songs still missing: songs uploaded
        // between two calls don't move it, so none is skipped (0.21.9)
        const counts = sc.scoreCounts();
        const wants = (w: { song_id: number }) => !a.missing_only || !counts[w.song_id];
        const have = wanted.filter((w) => counts[w.song_id]).length;
        const page: typeof wanted = [];
        let next = a.offset;
        for (; next < wanted.length && page.length < MAX_LINKS_PER_CALL; next++) if (wants(wanted[next])) page.push(wanted[next]);
        const expires: string[] = [];
        const links = page.map((w) => {
          const l = sc.createUploadLink(w.song_id, a.hours, ctx.auth.user.id);
          expires.push(l.expires_at);
          return { number: w.number, song_id: w.song_id, pages_now: counts[w.song_id] ?? 0, ...urls(l.token) };
        });
        const left = wanted.slice(next).filter(wants).length;
        return {
          links,
          songs: wanted.length,
          ...(a.missing_only ? { left_out_with_sheet_music: have } : {}),
          ...(not_found.length ? { not_found } : {}),
          ...(left ? { next_offset: next, more: `${left} more: call again with "offset": ${next}` } : {}),
          ...(expires.length ? { expires_at: expires[0] } : {}),
          upload,
          note,
        };
      }

      const songId = songOf(a);
      const l = sc.createUploadLink(songId, a.hours, ctx.auth.user.id);
      const info = sc.uploadLinkInfo(l.token);
      return {
        song: { id: songId, title: info.title, numbers: info.numbers, pages_now: info.pages },
        ...urls(l.token),
        expires_at: l.expires_at,
        up_to_pages: info.left,
        upload,
        note,
      };
    },
  },
  {
    name: 'canon_add_sheet_music', module: 'library', access: 'write', title: 'Add sheet music', annotations: WRITE,
    description: `Add a scan, photo or PDF to a song, with the file itself in the call: it goes after the song's existing pages. Give the song by song_id or number (e.g. "HP 178"; a bare number uses the first hymnal that has it). ${PARTS} A file the song already has is not added again (already_there). Only files the user gave you for this, each to its own song; many or large files: canon_sheet_music_upload_link. Answers with score_id, bytes, sha256 and files_now. Example: {"number":"HP 178","name":"HP 178.pdf","content":"JVBERi0…","sha256":"…"}.`,
    input: FileInput,
    handler: (a, ctx) => {
      const songId = songOf(a);
      return receive(a, ctx, songId, 'add', (data) => {
        const same = sc.sameScore(songId, data);
        if (same) return { score_id: same.id, already_there: true };
        return { score_id: sc.addScore(songId, { name: a.name, mime: '', data }).at(-1)!.id };
      });
    },
  },
  {
    name: 'canon_replace_sheet_music', module: 'library', access: 'write', title: 'Replace sheet music', annotations: DESTRUCTIVE,
    description: `Put another file in the place of one of a song's scans, photos or PDFs. The old file is deleted and can't be brought back here: tell the user which song and file, and send confirm: true only after they agree. score_id and old_sha256 are the old file's id and sha256 from canon_sheet_music; if it has changed since, nothing is replaced. Give the song by song_id or number. ${PARTS} Only files the user gave you for this. Answers with the new score_id, bytes, sha256 and files_now. Example: {"song_id":12,"score_id":34,"old_sha256":"…","confirm":true,"name":"HP 178.pdf","content":"JVBERi0…","sha256":"…"}.`,
    input: {
      ...FileInput,
      score_id: Id.describe('the file to replace'),
      old_sha256: z.string().max(100),
      confirm: z.boolean().default(false).describe('true once the user has agreed'),
    },
    handler: (a, ctx) => {
      if (!a.confirm) throw new InputError('Ask the user first: the old file is deleted for good. Then send confirm: true. Nothing was replaced.');
      const songId = songOf(a);
      // said with the first part already; checked once more when the file is put in place
      if (!a.upload_id) sc.scoreToReplace(a.score_id, songId, a.old_sha256);
      return receive(a, ctx, songId, `replace ${a.score_id}`, (data) => ({ score_id: sc.replaceScore(a.score_id, songId, a.old_sha256, { name: a.name, data }), replaced: a.score_id }));
    },
  },
];
