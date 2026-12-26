// Melodies (0.21.0): a song's melody in numbered notation (jianpu), typed by the church's musicians in jpFun's notation
// (https://github.com/madderscientist/jpFun) and drawn in the browser — in the song's editor and on Outputs → Sheet
// music. Only the source text is kept here. Like sheet music it is for the musicians inside Canon: it is not a column
// of songs, so canon_save_song / canon_get_library_item never see it; AI assistants read and write it only through
// canon_melody / canon_save_melody, when the administrator shares melodies (server/mcp-tools/melodies.ts).
import type { L10n } from '../../shared/types.ts';
import { all, get, run } from '../db.ts';
import { BadRequest, NotFound } from '../lib/table.ts';
import { MAX_MELODY_CHARS, guardJianpu, normalizeJianpu } from '../../shared/jianpu-prep.ts';
import { fillHint, JIANPU_HINTS } from '../../shared/jianpu-messages.ts';
import { logChange } from './changelog.ts';

export { MAX_MELODY_CHARS };

/**
 * The notation a melody saved now is written in: 2 = jpFun 2.0.0 (0.25.1). From before: 1 = jpFun 1.4.0 (0.21.6), 0 = jpFun
 * 0.8.0. (The column's default is 1: a melody saved before 0.25.1 has 0 or 1.)
 */
export const NOTATION = 2;

export const melodyFor = (songId: number): string | null =>
  get<{ source: string }>('SELECT source FROM song_melodies WHERE song_id = ?', songId)?.source ?? null;

/**
 * Save a song's melody; an empty one removes it. Returns what is kept: Chinese-keyboard punctuation in the notes is kept
 * as the notation's own ("，" → ","), and a melody that asks for more than a hymn ever needs (it would freeze the pages
 * that draw it) is refused — shared/jianpu-prep.ts. `notation`: it comes from an older Canon (a library file) and
 * is written in that notation: kept as it is and marked, for server/repo/melody-upgrade.ts to turn into today's notation.
 */
export function setMelody(songId: number, source: string, o: { notation?: number } = {}): string | null {
  const song = get<{ title: string }>('SELECT title FROM songs WHERE id = ?', songId);
  if (!song) throw new NotFound('That song does not exist.');
  const text = normalizeJianpu(source.replace(/\r\n?/g, '\n').replace(/\s+$/, '')).text;
  if (text.length > MAX_MELODY_CHARS) throw new BadRequest(`A melody can be up to ${MAX_MELODY_CHARS.toLocaleString('en')} characters.`);
  const tooMuch = guardJianpu(text).find((p) => p.error);
  if (tooMuch) throw new BadRequest(fillHint(JIANPU_HINTS[tooMuch.code] ?? 'This melody asks for too much.', tooMuch.vars ?? {}));
  const before = melodyFor(songId);
  if (text === (before ?? '')) return before;
  if (text) {
    run(`INSERT INTO song_melodies (song_id, source, notation) VALUES (?, ?, ?)
         ON CONFLICT (song_id) DO UPDATE SET source = excluded.source, notation = excluded.notation, updated_at = datetime('now')`,
    songId, text, o.notation ?? NOTATION);
  } else {
    run('DELETE FROM song_melodies WHERE song_id = ?', songId);
  }
  const title = JSON.parse(song.title || '{}') as L10n;
  logChange({ entity: 'songs', entity_id: songId, action: 'update', before: { title, melody: before ?? '' }, after: { title, melody: text } });
  return text || null;
}

/**
 * The melodies of a service's songs, by song id (0.21.3: drawn on its slides and bulletin). Only for signed-in staff:
 * the render that AI tools, share pages and approvals use doesn't carry them.
 */
export function serviceMelodies(serviceId: number): Record<number, string> {
  return Object.fromEntries(all<{ song_id: number; source: string }>(
    `SELECT DISTINCT m.song_id, m.source FROM service_items i JOIN song_melodies m ON m.song_id = i.ref_id
     WHERE i.service_id = ? AND i.kind = 'song'`, serviceId,
  ).map((r) => [r.song_id, r.source]));
}

/** The songs that have a melody (for the Library list). */
export const melodySongIds = (): number[] => all<{ song_id: number }>('SELECT song_id FROM song_melodies ORDER BY song_id').map((r) => r.song_id);
