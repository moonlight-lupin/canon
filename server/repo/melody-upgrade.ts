// Melodies written before Canon 0.21.6 — for jpFun 0.8.0 — are turned into today's notation (jpFun 1.4.0), so they draw
// as they did: `{}` in the words for each held beat, `@br() @br()` for `@br(2)` (server/lib/jianpu-upgrade.ts says what
// and why). They are the melodies marked notation 0: every melody in a database from before (migration 45, which keeps
// a copy of the database first), and a melody brought in from an older Canon's library file. jpFun runs in its worker
// thread with a time limit, so a melody that takes too long holds up nothing; one that can't be turned is kept as it is
// and named in the log, for a musician to look at.
import type { L10n } from '../../shared/types.ts';
import { all, get, run } from '../db.ts';
import { jpFunWorker } from '../lib/jianpu-check.ts';
import { logChange } from './changelog.ts';
import { NOTATION } from './melodies.ts';

interface Upgraded { text: string; held: boolean }
const TIME_LIMIT_MS = 8000;

let running: Promise<{ changed: number; kept: number }> | null = null;

/** Turn every melody still in the old notation into today's. Safe to call at any time, and twice at once. */
export function upgradeMelodies(): Promise<{ changed: number; kept: number }> {
  return (running ??= upgrade().finally(() => (running = null)));
}

async function upgrade(): Promise<{ changed: number; kept: number }> {
  const rows = all<{ song_id: number; source: string }>('SELECT song_id, source FROM song_melodies WHERE notation < ? ORDER BY song_id', NOTATION);
  if (!rows.length) return { changed: 0, kept: 0 };
  // all at once; when that fails (one melody too slow, or too much), each by itself
  let done = await jpFunWorker<Upgraded[]>({ upgrade: rows.map((r) => r.source) }, TIME_LIMIT_MS + 250 * rows.length);
  if (done?.length !== rows.length) {
    done = [];
    for (const r of rows) done.push((await jpFunWorker<Upgraded[]>({ upgrade: [r.source] }, TIME_LIMIT_MS))?.[0] ?? { text: r.source, held: false });
  }
  let changed = 0;
  let kept = 0;
  rows.forEach((r, i) => {
    const { text, held } = done[i];
    const title = JSON.parse(get<{ title: string }>('SELECT title FROM songs WHERE id = ?', r.song_id)?.title || '{}') as L10n;
    // only the melody as it was read: one changed meanwhile is already today's
    const saved = run('UPDATE song_melodies SET source = ?, notation = ? WHERE song_id = ? AND source = ? AND notation < ?', text, NOTATION, r.song_id, r.source, NOTATION);
    if (!saved.changes) return;
    if (!held) {
      kept++;
      console.warn(`melodies: the melody of "${title.en ?? Object.values(title)[0] ?? r.song_id}" could not be checked for held beats (-); if its words sit one place early, add {} under each held beat.`);
    }
    if (text !== r.source) {
      changed++;
      logChange({ entity: 'songs', entity_id: r.song_id, action: 'update', before: { title, melody: r.source }, after: { title, melody: text }, summary: 'Melody turned into the notation of jpFun 1.x' });
    }
  });
  if (changed || kept) console.log(`melodies: ${changed} turned into today's notation (jpFun 1.x)${kept ? `, ${kept} kept as written` : ''}.`);
  return { changed, kept };
}
