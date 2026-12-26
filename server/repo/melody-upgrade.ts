// Melodies written for an earlier jpFun are turned into today's notation (jpFun 2.0.0), so they draw as they did
// (server/lib/jianpu-upgrade.ts says what and why): from jpFun 0.8.0 (Canon before 0.21.6) and 1.4.0 (before 0.25.1).
// They are the melodies whose `notation` is below today's: every melody in a database from before, and a melody brought
// in from an older Canon's library file. The melody as it was stays in the change log. jpFun runs in its worker thread
// with a time limit, so a melody that takes too long holds up nothing; one that can't be turned is kept as it is and
// named in the log, for a musician to look at.
import type { L10n } from '../../shared/types.ts';
import { all, get, run } from '../db.ts';
import { jpFunWorker } from '../lib/jianpu-check.ts';
import type { NotTurned } from '../lib/jianpu-upgrade.ts';
import { logChange } from './changelog.ts';
import { NOTATION } from './melodies.ts';

interface Upgraded { text: string; left: NotTurned[] }
const TIME_LIMIT_MS = 8000;

/** What a musician should look at in a melody that could not be turned. */
const LOOK_AT: Record<NotTurned, string> = {
  held: 'could not be checked for held beats (-); if its words sit one place early, add {} under each held beat.',
  octaves: 'has brackets that moved notes by an octave, and could not be turned; ( ) is now a slur. Write a comma after a note for an octave lower, an apostrophe for an octave higher.',
};

let running: Promise<{ changed: number; kept: number }> | null = null;

/** Turn every melody still in the old notation into today's. Safe to call at any time, and twice at once. */
export function upgradeMelodies(): Promise<{ changed: number; kept: number }> {
  return (running ??= upgrade().finally(() => (running = null)));
}

async function upgrade(): Promise<{ changed: number; kept: number }> {
  const rows = all<{ song_id: number; source: string; notation: number }>('SELECT song_id, source, notation FROM song_melodies WHERE notation < ? ORDER BY song_id', NOTATION);
  if (!rows.length) return { changed: 0, kept: 0 };
  // all at once; when that fails (one melody too slow, or too much), each by itself
  let done = await jpFunWorker<Upgraded[]>({ upgrade: rows.map((r) => ({ source: r.source, from: r.notation })) }, TIME_LIMIT_MS + 250 * rows.length);
  if (done?.length !== rows.length) {
    done = [];
    for (const r of rows) done.push((await jpFunWorker<Upgraded[]>({ upgrade: [{ source: r.source, from: r.notation }] }, TIME_LIMIT_MS))?.[0] ?? { text: r.source, left: r.notation < 1 ? ['held'] : [] });
  }
  let changed = 0;
  let kept = 0;
  rows.forEach((r, i) => {
    const { text, left } = done[i];
    const title = JSON.parse(get<{ title: string }>('SELECT title FROM songs WHERE id = ?', r.song_id)?.title || '{}') as L10n;
    // only the melody as it was read: one changed meanwhile is already today's
    const saved = run('UPDATE song_melodies SET source = ?, notation = ? WHERE song_id = ? AND source = ? AND notation < ?', text, NOTATION, r.song_id, r.source, NOTATION);
    if (!saved.changes) return;
    if (left.length) kept++;
    for (const what of left) console.warn(`melodies: the melody of "${title.en ?? Object.values(title)[0] ?? r.song_id}" ${LOOK_AT[what]}`);
    if (text !== r.source) {
      changed++;
      logChange({ entity: 'songs', entity_id: r.song_id, action: 'update', before: { title, melody: r.source }, after: { title, melody: text }, summary: 'Melody turned into the notation of jpFun 2.0' });
    }
  });
  if (changed || kept) console.log(`melodies: ${changed} turned into today's notation (jpFun 2.0)${kept ? `, ${kept} kept as written` : ''}.`);
  return { changed, kept };
}
