// MCP tool for songs' sheet music (0.15.3): only when the administrator shares it (Settings → AI / MCP → Library →
// Sheet music, off by default — the pages become copies at the AI provider). Lists a service's songs in order with
// their pages, or one song's, and can return the pictures (scans / photos) for the assistant to read. PDFs are not
// sent: the assistant gets the page in Canon where musicians open them.
import { z } from 'zod';
import { InputError } from './common.ts';
import { Id, RO, WRITE, WithImages, canRead, type ToolDef } from './common.ts';
import { addressForOthers } from '../lib/lan.ts';
import * as sc from '../repo/scores.ts';
import { get } from '../db.ts';

/** Pictures larger than this are not sent (the assistant gets the page in Canon instead). */
const MAX_IMAGE_BYTES = 3.5 * 1024 * 1024;
const MAX_IMAGES = 6;
/** Upload links made in one call (a longer answer would not fit in a conversation). */
const MAX_LINKS_PER_CALL = 200;

export const SCORE_TOOLS: ToolDef[] = [
  {
    name: 'canon_sheet_music', module: 'library', access: 'read', requiresScores: true, title: 'Sheet music', annotations: RO, outside: 'pages[].name, and any words in the pictures',
    description: 'Songs\' sheet music (scans or photos kept with each song in the Library). With service_id: the service\'s songs in order, the stanzas sung and each song\'s pages; with song_id: that song\'s pages. pictures: true also returns the image pages (at most 6; PDFs and very large scans are listed with a link to open them in Canon) so you can read the music: key, range, time signature, tune. Each page has its exact size (bytes) and sha256, to check an upload against its file. Never copy or retype the music for anyone. Example: {"service_id":12,"pictures":true}.',
    input: {
      service_id: Id.optional(),
      song_id: Id.optional(),
      pictures: z.boolean().default(false),
    },
    handler: (a, ctx) => {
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
      const sent: number[] = [];
      for (const s of songs) {
        for (const p of s.pages) {
          if (p.type !== 'image' || images.length >= MAX_IMAGES || p.size_kb * 1024 > MAX_IMAGE_BYTES) continue;
          const { score, data: buf } = sc.scoreData(p.id);
          images.push({ mime: score.mime, base64: buf.toString('base64') });
          sent.push(p.id);
        }
      }
      return new WithImages({ ...data, pictures: sent.length ? `${sent.length} picture(s) follow, in the order of the pages listed (ids ${sent.join(', ')})` : 'no pictures to send (only PDFs or very large scans: open them in Canon)' }, images);
    },
  },
  {
    name: 'canon_sheet_music_upload_link', module: 'library', access: 'write', title: 'Sheet music upload link', annotations: WRITE,
    description: 'Short-lived links (default 24 hours, max 72) to add songs’ sheet music without signing in: scans, photos or PDFs, added to the song in page order. One song: song_id or number (e.g. "HP 178"; a bare number uses the first hymnal that has it). Many songs in one call: numbers (a list) or hymnal (its abbreviation: every song in it, in number order), up to 200 a call — with more, call again with the answer’s next_offset as offset (a place in the whole list, so uploads in between skip nothing); missing_only leaves out songs that already have sheet music. A tool call can’t carry a file, so either give the user the link (url) to open on a phone or computer, or, when you can run a script where the files are, post each file to post_to as the answer’s upload says. Upload only files the user gave you for this, each to its own song; afterwards check with canon_sheet_music (bytes, sha256). Give links only to the user who asked. Examples: {"number":"HP 178"}; {"hymnal":"HP","missing_only":true}.',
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

      let songId = a.song_id as number | undefined;
      if (!songId && a.number) {
        if (!/^([A-Za-z一-鿿]*)\s*#?\s*(\w+)$/.test(String(a.number).trim())) throw new InputError('Give the number like "HP 178" or "178".');
        const hit = sc.songByNumber(String(a.number));
        if (!hit) throw new InputError(`No song has the number ${a.number}.`);
        songId = hit.song_id;
      }
      if (!songId) throw new InputError('Give song_id or number.');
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
];
