// Melodies written before Canon 0.21.6 (jpFun 0.8.0), turned into today's notation (jpFun 1.4.0) so they draw as they
// did. Three things changed in jpFun between the two:
//  1. A held beat (-) takes a word, like a note or a rest. It took none: every word after one would sit one place early.
//     Each held beat that has words after it gets `{}` in every line of words.
//  2. `@br(2)` was "two lines down"; the number is now the space above the next line. It becomes `@br() @br()`.
//     `@pagebreak()` / `@pb()` are gone: a new page is `@page()`.
//  3. `*`, `_` and `^` in the words now mean italic or bold, underlined and raised. They were printed as typed: each
//     gets a backslash, which prints it.
// Pure text in, text out; jpFun is passed in (this runs in a worker thread: server/lib/jianpu-worker.ts, called by
// server/repo/melody-upgrade.ts). A melody jpFun can't read comes back with 2 and 3 only: it wasn't drawn before either.
import { notesOnly } from '../../shared/jianpu-prep.ts';

const LYRIC_LINE = /^(\s*L(?:\([^)\n]*\))?\s*:)(.*)$/;

/** 2. `@br(n)` → n times `@br()` (none for 0); `@pagebreak(…)` / `@pb(…)` → `@page(…)`. Only in the notes. */
export function upgradeBreaks(source: string): string {
  let out = '';
  let last = 0;
  for (const m of notesOnly(source).matchAll(/@(br|pagebreak|pb)\s*\(([^)]*)\)/g)) {
    const arg = m[2].trim();
    let to: string | null = null;
    if (m[1] === 'br') {
      if (/^\d+(\.\d+)?$/.test(arg)) to = Array.from({ length: Math.min(4, Math.floor(Number(arg))) }, () => '@br()').join(' ');
    } else {
      // its one value was `justify`
      to = `@page(${!arg || /=/.test(arg) ? arg : `justify=${arg}`})`;
    }
    if (to === null) continue;
    out += source.slice(last, m.index) + to;
    last = m.index + m[0].length;
  }
  return out + source.slice(last);
}

/** 3. `*`, `_`, `^` in the lines of words: printed as typed, so each gets a backslash (unless it has one). */
export function upgradeWordMarks(source: string): string {
  return source.split('\n').map((line) => {
    const m = LYRIC_LINE.exec(line);
    return m ? m[1] + m[2].replace(/(\\.)|([*_^])/g, (_all, escaped: string | undefined, mark: string) => escaped ?? `\\${mark}`) : line;
  }).join('\n');
}

interface Run { text?: string }
interface Voice { lyrics: { tokens: (Run[] | null)[] }[]; lyricTokenSpan(row: number, index: number): { start: number; end: number } | undefined }
interface LyricsAttachment { kind?: string; targets?: { ast?: unknown }[]; nameHost?: { ast?: Voice } }
export interface JpFunForUpgrade {
  compileScore: (source: string, options?: Record<string, unknown>) => { lowering: { attachments: unknown[] } };
  DashNode: abstract new (...a: never[]) => unknown;
}

/** Each part's notes, rests and held beats in the order they take words (is it a held beat?), and its lines of words. */
function wordSlots(jp: JpFunForUpgrade, source: string): { held: boolean[]; voice: Voice }[] {
  const r = jp.compileScore(source, {});
  return (r.lowering.attachments.flat(8) as LyricsAttachment[])
    .filter((a) => a?.kind === 'lyrics' && Array.isArray(a.targets) && a.nameHost?.ast?.lyrics)
    .map((a) => ({ held: a.targets!.map((t) => t.ast instanceof jp.DashNode), voice: a.nameHost!.ast! }));
}

const textOf = (runs: Run[] | null) => (runs ?? []).map((r) => r.text ?? '').join('');
/**
 * Which note or rest (counting those only) each word of each line of words is under. Before: a held beat took no word.
 * After: it takes one. The words that were under a note before must be under the same note after (words there were no
 * notes for were not shown; they may now fall under held beats at the end).
 */
const placing = (parts: { held: boolean[]; voice: Voice }[], heldTakeWords: boolean) => parts.flatMap(({ held, voice }) => voice.lyrics.map((row) => {
  const out: string[] = [];
  if (!heldTakeWords) {
    row.tokens.slice(0, held.filter((h) => !h).length).forEach((t, i) => textOf(t).trim() && out.push(`${i} ${textOf(t)}`));
    return out;
  }
  let note = -1;
  held.forEach((h, i) => {
    if (!h) note++;
    const word = i < row.tokens.length ? textOf(row.tokens[i]) : '';
    if (word.trim()) out.push(`${h ? 'held' : note} ${word}`);
  });
  return out;
}));
const samePlacing = (before: string[][], after: string[][]) => before.length === after.length && before.every((row, r) => row.every((w, i) => after[r][i] === w));

/** 1. `{}` for each held beat with words after it, in every line of words. Throws when it can't be done safely. */
export function upgradeHeldBeats(jp: JpFunForUpgrade, source: string): string {
  const parts = wordSlots(jp, source);
  const inserts: { at: number; count: number }[] = [];
  for (const { held, voice } of parts) {
    if (!held.includes(true)) continue;
    voice.lyrics.forEach((row, r) => {
      if (row.tokens.includes(null)) throw new Error('a word over several notes');
      let word = 0;
      let waiting = 0;
      for (const h of held) {
        if (word >= row.tokens.length) break;
        if (h) {
          waiting++;
          continue;
        }
        if (waiting) {
          const span = voice.lyricTokenSpan(r, word);
          if (!span) throw new Error('a word without a place in the text');
          inserts.push({ at: span.start, count: waiting });
          waiting = 0;
        }
        word++;
      }
    });
  }
  if (!inserts.length) return source;
  let text = source;
  for (const { at, count } of inserts.sort((a, b) => b.at - a.at)) {
    // "A- men" → "A- {} men"; "阿们" → "阿{}们"
    const spaced = at === 0 || /\s/.test(text[at - 1]);
    text = text.slice(0, at) + (spaced ? '{} ' : '{}').repeat(count) + text.slice(at);
  }
  // every word under the note or rest it was under
  if (!samePlacing(placing(parts, false), placing(wordSlots(jp, text), true))) throw new Error('the words would not be where they were');
  return text;
}

/** A melody written for jpFun 0.8.0 (Canon before 0.21.6) in today's notation. `held` is false when 1 could not be done. */
export function upgradeMelodySource(jp: JpFunForUpgrade, source: string): { text: string; held: boolean } {
  const text = upgradeWordMarks(upgradeBreaks(source));
  try {
    return { text: upgradeHeldBeats(jp, text), held: true };
  } catch {
    return { text, held: false };
  }
}
