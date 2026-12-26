// Melodies written for an earlier jpFun, turned into today's notation (jpFun 2.0.0) so they draw as they did.
// From jpFun 0.8.0 (Canon before 0.21.6) to 1.4.0:
//  1. A held beat (-) takes a word, like a note or a rest. It took none: every word after one would sit one place early.
//     Each held beat that has words after it gets `{}` in every line of words.
//  2. `@br(2)` was "two lines down"; the number is now the space above the next line. It becomes `@br() @br()`.
//     `@pagebreak()` / `@pb()` are gone: a new page is `@page()`.
//  3. `*`, `_` and `^` in the words now mean italic or bold, underlined and raised. They were printed as typed: each
//     gets a backslash, which prints it.
// From jpFun 1.4.0 (Canon before 0.25.1) to 2.0.0:
//  4. Brackets were octave marks (another jianpu program's): ( and ] an octave lower, [ and ) an octave higher, for all
//     notes after them. Now ( … ) is a slur or a tie, and [ ] mean nothing: notes would move by octaves without an error.
//     Each note they moved gets its own , or ' and the brackets go.
//  5. `@volta(a, b, 1, open=true)`, an ending drawn without its closing hook, is now `open=b`: where it is drawn to.
//  6. `@adjust`'s dw and dh (more room for something) are now dl and dr (left, right) and db (below).
// Pure text in, text out; jpFun is passed in (this runs in a worker thread: server/lib/jianpu-worker.ts, called by
// server/repo/melody-upgrade.ts). A melody jpFun can't read comes back without 1 and 4: it wasn't drawn before either.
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
interface LyricsAttachment { kind?: string; nodes?: readonly { ast?: unknown }[]; nameHost?: { ast?: Voice } }
interface NoteAst { name: string; octave: number; sourceSpan: { start: number; end: number } }
export interface JpFunForUpgrade {
  compileScore: (source: string, options?: Record<string, unknown>) => { lowering: { attachments: unknown[]; astToTemporal: Map<unknown, unknown> }; layout: { hostOf: (node: never) => { ports: Record<string, unknown> } | undefined } };
  DashNode: abstract new (...a: never[]) => unknown;
  NoteNode: abstract new (...a: never[]) => unknown;
}

/** Each part's notes, rests and held beats in the order they take words (is it a held beat?), and its lines of words. */
function wordSlots(jp: JpFunForUpgrade, source: string): { held: boolean[]; voice: Voice }[] {
  const r = jp.compileScore(source, {});
  return (r.lowering.attachments.flat(8) as LyricsAttachment[])
    .filter((a) => a?.kind === 'lyrics' && Array.isArray(a.nodes) && a.nameHost?.ast?.lyrics)
    .map((a) => ({
      // (its nodes are bar lines too: those a word can stand under have a place for one)
      held: a.nodes!.filter((n) => r.layout.hostOf(n as never)?.ports.lyric).map((n) => n.ast instanceof jp.DashNode),
      voice: a.nameHost!.ast!,
    }));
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

// ---------------------------------------------------------------- from jpFun 1.4.0 to 2.0.0

/** The notes as jpFun reads them, at the same places: without the words, quoted text and comments. */
const notesText = (source: string) => notesOnly(source).replace(/%[^\n]*/g, (m) => ' '.repeat(m.length));

/** Functions whose values hold notes. In any other function's, parentheses are part of a sum. */
const HOLDS_NOTES = new Set('/ div . dot up down grace tuplet stack & voice v voices vs box adjust adj arp arpeggio slide tremolo trem head'.split(' '));
const CALL = /@([\w$]+|[^\s\w(){}[\]@"]+)\(/y;
const PART = /[ \t]*N(\([^)\n]*\))?[ \t]*:/y;

/**
 * 4. The brackets that moved the octave, and by how many octaves each place in the text was moved. What a { … }, a
 * function or a part (N:) changed ended with it. `sums` are the functions with parentheses that are a sum.
 */
function octaveMarks(notes: string): { marks: number[]; moved: number[]; sums: [number, number][]; inFunction: boolean[] } {
  const marks: number[] = [];
  const inFunction: boolean[] = [];
  const moved: number[] = [];
  const sums: [number, number][] = [];
  const open: { by: '{' | '(' | 'N'; octave: number; start: number; notes: boolean; depth: number; sum: boolean }[] = [];
  let octave = 0;
  const close = (at: number) => {
    const o = open.pop()!;
    octave = o.octave;
    if (o.sum) sums.push([o.start, at]);
  };
  for (let i = 0; i < notes.length; i++) {
    const ch = notes[i];
    const top = open.at(-1);
    if (ch === '\n' && top?.by === 'N') close(i);
    let opened: RegExpExecArray | null = null;
    if (i === 0 || notes[i - 1] === '\n') {
      PART.lastIndex = i;
      if ((opened = PART.exec(notes))) open.push({ by: 'N', octave, start: i, notes: true, depth: 0, sum: false });
    }
    if (!opened && ch === '@') {
      CALL.lastIndex = i;
      if ((opened = CALL.exec(notes))) open.push({ by: '(', octave, start: i, notes: HOLDS_NOTES.has(opened[1]), depth: 0, sum: false });
    }
    if (opened) {
      for (let k = 0; k < opened[0].length; k++) moved[i + k] = octave;
      i += opened[0].length - 1;
      continue;
    }
    if (ch === '{') open.push({ by: '{', octave, start: i, notes: true, depth: 0, sum: false });
    else if (ch === '}') {
      if (top?.by === '{') close(i);
    } else if ('()[]'.includes(ch)) {
      const call = open.findLast((o) => o.by === '(');
      if (ch === ')' && call?.depth === 0) {
        while (open.at(-1) !== call) close(i);
        close(i);
      } else {
        if (call && ch === '(') call.depth++;
        if (call && ch === ')') call.depth--;
        if (call && !call.notes) call.sum = true;
        else {
          marks.push(i);
          octave += ch === '(' || ch === ']' ? -1 : 1;
        }
      }
    }
    moved[i] = octave;
    inFunction[i] = open.at(-1)?.by === '(';
  }
  return { marks, moved, sums, inFunction };
}

/** Each note that sounds (not a rest or a beat mark), where it is written and its octave marks. */
function notesOf(jp: JpFunForUpgrade, source: string): NoteAst[] {
  const notes = [...jp.compileScore(source, {}).lowering.astToTemporal.keys()].filter((n) => n instanceof jp.NoteNode) as NoteAst[];
  // (jpFun lists a note in @/( … ) twice)
  return [...new Map(notes.filter((n) => /^[1-7A-G]$/.test(n.name)).map((n) => [n.sourceSpan.start, n])).values()].sort((a, b) => a.sourceSpan.start - b.sourceSpan.start);
}

/** The brackets become , and ' on the notes they moved. Throws when it can't be done safely. */
export function upgradeOctaveBrackets(jp: JpFunForUpgrade, source: string): string {
  const plain = notesText(source);
  if (!/[()[\]]/.test(plain)) return source;
  const { marks, moved, sums, inFunction } = octaveMarks(plain);
  if (!marks.length) return source;
  // directly inside a function a comma ends a value; brackets kept it with its note
  if (marks.some((m) => inFunction[m] && /[(\])[]\s*[#bn]*[1-7A-G]*,|,\s*[)\][(]/.test(source.slice(Math.max(0, m - 8), m + 8)))) throw new Error('a comma inside a function');
  const chars = source.split('');
  for (const m of marks) chars[m] = ' ';
  const notes = notesOf(jp, chars.join(''));
  // each changed place: from, to, what is written there now
  const edits: [number, number, string][] = marks.map((m) => [m, m + 1,
    // "6(#3" → "6 #3": what stood on either side must not run together
    /[\w#',!]/.test(source[m - 1] ?? '') && /[\w#]/.test(source[m + 1] ?? '') ? ' ' : '']);
  for (const { octave, sourceSpan: { start, end } } of notes) {
    if (sums.some(([a, b]) => start > a && start < b)) throw new Error('a note in a function with a sum');
    const by = moved[start];
    if (!by) continue;
    const typed = source.slice(start, end);
    const number = /^([#bn]*[1-7])([#bn,']*)(!?)$/.exec(typed);
    const letter = /^([A-G][#bn]*)(?:\d+)?([#bn]*)(!?)$/.exec(typed);
    const to = octave + by;
    if (number) {
      const note = `${number[1]}${number[2].replace(/[,']/g, '')}${(to < 0 ? ',' : "'").repeat(Math.abs(to))}${number[3]}`;
      edits.push([start, end, to < 0 && inFunction[start] ? `{${note}}` : note]);
    } else if (letter && to >= 0) edits.push([start, end, `${letter[1]}${to}${letter[2]}${letter[3]}`]);
    else throw new Error('a note written another way');
  }
  let text = source;
  for (const [a, b, to] of edits.sort((x, y) => y[0] - x[0])) text = text.slice(0, a) + to + text.slice(b);
  // the same notes, each in the octave it was in
  const after = notesOf(jp, text);
  if (after.length !== notes.length || notes.some((n, i) => after[i].name !== n.name || after[i].octave !== n.octave + moved[n.sourceSpan.start])) throw new Error('the notes would not be where they were');
  return text;
}

/** A function's values, split at its commas: [from, to) of each, spaces left out. */
function valuesOf(notes: string, from: number): { values: [number, number][]; end: number } | null {
  const values: [number, number][] = [];
  let depth = 0;
  let start = from;
  for (let i = from; i < notes.length; i++) {
    const ch = notes[i];
    if ('({['.includes(ch)) depth++;
    if ((ch === ')' && depth === 0) || (ch === ',' && depth === 0)) {
      const typed = notes.slice(start, i);
      values.push([start + typed.length - typed.trimStart().length, start + typed.trimEnd().length]);
      start = i + 1;
      if (ch === ')') return { values, end: i };
    } else if (')}]'.includes(ch)) depth--;
  }
  return null;
}

/** 5 and 6: `@volta(…, open=true)` → `open=<its later label>`; `@adjust(…, dw=, dh=)` → `dl=, dr=, db=`. Only in the notes. */
export function upgradeNamedValues(source: string): string {
  const notes = notesText(source);
  const edits: [number, number, string][] = [];
  for (const m of notes.matchAll(/@(volta|adjust|adj)\(/g)) {
    const v = valuesOf(notes, m.index + m[0].length);
    if (!v) continue;
    const parts = v.values.map(([a, b]) => source.slice(a, b));
    parts.forEach((p, i) => {
      const [a, b] = v.values[i];
      if (m[1] === 'volta') {
        const open = /^open\s*=\s*(true|false)$/.exec(p);
        if (!open) return;
        const at = (label: string) => notes.search(new RegExp(`@${label}(?![\\w(])`));
        const labels = parts.slice(0, 2);
        if (open[1] === 'true' && labels.every((l) => /^\w+$/.test(l))) edits.push([a, b, `open=${at(labels[0]) > at(labels[1]) ? labels[0] : labels[1]}`]);
        // false was how it is without it
        else if (open[1] === 'false') edits.push([source.lastIndexOf(',', a), b, '']);
        return;
      }
      // named, or the fourth and fifth value
      const size = /^(?:(dw|dh)\s*=\s*)?(-?\d+(?:\.\d+)?)(em|px)?$/.exec(p);
      const which = size?.[1] ?? (size && i === 3 ? 'dw' : size && i === 4 ? 'dh' : null);
      if (!size || !which) return;
      const unit = size[3] ?? '';
      const half = Number(size[2]) / 2;
      edits.push([a, b, which === 'dw' ? `dl=${half}${unit}, dr=${half}${unit}` : `db=${size[2]}${unit}`]);
    });
  }
  let text = source;
  for (const [a, b, to] of edits.sort((x, y) => y[0] - x[0])) text = text.slice(0, a) + to + text.slice(b);
  return text;
}

/** What could not be turned, so a musician looks at it: the words under held beats (1), the octaves in brackets (4). */
export type NotTurned = 'held' | 'octaves';

/**
 * A melody in today's notation, from the one it was written in (song_melodies.notation): 0 = jpFun 0.8.0 (Canon before
 * 0.21.6), 1 = jpFun 1.4.0 (before 0.25.1).
 */
export function upgradeMelodySource(jp: JpFunForUpgrade, source: string, from = 0): { text: string; left: NotTurned[] } {
  const left: NotTurned[] = [];
  let text = upgradeNamedValues(source);
  if (from < 1) text = upgradeWordMarks(upgradeBreaks(text));
  try {
    text = upgradeOctaveBrackets(jp, text);
  } catch {
    left.push('octaves');
  }
  if (from < 1) {
    try {
      text = upgradeHeldBeats(jp, text);
    } catch {
      left.push('held');
    }
  }
  return { text, left };
}
