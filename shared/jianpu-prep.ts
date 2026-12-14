// Before and after jpFun draws a melody (0.21.0, from an adversarial test of the melody editor). Shared by the browser
// (src/components/jianpu-worker.ts) and the server's check for AI assistants (server/lib/jianpu-worker.ts), so both say
// the same. jpFun 1.4.0 from Canon 0.21.6 (0.8.0 before: server/lib/jianpu-upgrade.ts turns melodies written for it into
// today's notation). Four things jpFun doesn't do for us:
//  1. Chinese-keyboard punctuation — a full-width comma "，" for an octave lower, "’" for higher, "－" or "—" for a held
//     beat, "｜" for a bar line, full-width digits — was silently dropped: wrong notes, no warning. In the notes (not the
//     words, not quoted text) it is turned into the notation's own characters, one for one.
//  2. A melody that asks for too much (a number in the millions, thousands of bars) froze the page or ran the server out of
//     memory. It is refused before jpFun sees it; the drawing also runs with a time limit (in a worker).
//  3. jpFun never starts a new line by itself: a hymn typed without @br() was one crushed line. With no @br() at all,
//     Canon starts a new line every 4 bars, and says so.
//  4. Words beyond the last note were dropped without a word. Canon counts what was placed and says what is left over.
//     And a rest takes a word like a note does (0.21.1), and so does a held beat (0.21.6, jpFun 1.x), so words drift one
//     place early after one without {}: Canon says which line of words has a word under a rest or a held beat.
// Problems Canon adds have codes starting C_ (their words are in shared/jianpu-messages.ts).
import { jpFunVars } from './jianpu-messages.ts';

/** The longest melody Canon keeps (characters); the editor counts down to it, the server refuses beyond it. */
export const MAX_MELODY_CHARS = 50_000;

export interface PrepProblem { code: string; offset: number; error: boolean; vars?: Record<string, string> }

// ---------------------------------------------------------------- 1. Chinese-keyboard punctuation in the notes

/** One character for one, so positions in the text stay the same. */
const FULL_TO_NOTATION: Record<string, string> = {
  '，': ',', '、': ',', '’': "'", '‘': "'", '′': "'", '＇': "'", '｜': '|', '－': '-', '—': '-', '–': '-', '―': '-', 'ー': '-',
  '：': ':', '（': '(', '）': ')', '｛': '{', '｝': '}', '＃': '#', '＠': '@', '／': '/', '．': '.', '　': ' ', '＝': '=', '＂': '"',
};
for (let i = 0; i < 10; i++) FULL_TO_NOTATION[String.fromCharCode(0xff10 + i)] = String(i);

/** Is this source line a line of words (L:, L(name):, also with a full-width colon) or a heading (H.…:)? */
const WORDS_LINE = /^\s*(L(\([^)\n]*\))?\s*[:：]|H\.)/;

/**
 * Turn Chinese-keyboard punctuation in the notes into the notation's own characters (not in words or quoted text).
 * Returns the new text and the characters that were changed (each once, in order).
 */
export function normalizeJianpu(source: string): { text: string; changed: string[] } {
  const changed: string[] = [];
  const out = source.split('\n').map((line) => {
    if (WORDS_LINE.test(line)) {
      // only the label's colon: "L：" → "L:"
      return line.replace(/^(\s*L(\([^)\n]*\))?\s*)：/, (_m, a: string) => (changed.includes('：') || changed.push('：'), `${a}:`));
    }
    let quoted = false;
    let s = '';
    for (const ch of line) {
      if (ch === '"') quoted = !quoted;
      const to = !quoted ? FULL_TO_NOTATION[ch] : undefined;
      if (to !== undefined) {
        if (!changed.includes(ch)) changed.push(ch);
        s += to;
      } else s += ch;
    }
    return s;
  });
  return { text: out.join('\n'), changed };
}

// ---------------------------------------------------------------- 2. what a hymn never needs

export const LIMITS = { number: 2000, bars: 400, dashes: 3000, depth: 40, lines: 120 };

/** Strings in quotes are left out (text such as @text("…") is not notation). */
const unquoted = (s: string) => s.replace(/"[^"\n]*"/g, (m) => ' '.repeat(m.length));
export const notesOnly = (source: string) => source.split('\n').map((l) => (WORDS_LINE.test(l) ? ' '.repeat(l.length) : unquoted(l))).join('\n');

/** Refuse what would take jpFun too long or too much memory, before it starts. */
export function guardJianpu(source: string): PrepProblem[] {
  const p: PrepProblem[] = [];
  const notes = notesOnly(source);
  for (const m of notes.matchAll(/@[\w./$-]+\s*\(([^)]*)\)/g)) {
    for (const n of m[1].matchAll(/-?\d+(\.\d+)?(e\d+)?/gi)) {
      if (Math.abs(Number(n[0])) > LIMITS.number) {
        p.push({ code: 'C_NUMBER_TOO_LARGE', offset: m.index! + m[0].indexOf('(') + 1 + n.index!, error: true, vars: { value: n[0], max: String(LIMITS.number) } });
        break;
      }
    }
  }
  const bars = barTokens(notes).length;
  if (bars > LIMITS.bars) p.push({ code: 'C_TOO_MANY_BARS', offset: 0, error: true, vars: { value: String(bars), max: String(LIMITS.bars) } });
  const dashes = (notes.match(/(^|\s)-(?=\s|\||$)/gm) ?? []).length;
  if (dashes > LIMITS.dashes) p.push({ code: 'C_TOO_MANY_HELD', offset: 0, error: true, vars: { value: String(dashes), max: String(LIMITS.dashes) } });
  let depth = 0;
  let deepest = 0;
  for (const ch of notes) {
    if (ch === '{' || ch === '(') deepest = Math.max(deepest, ++depth);
    else if (ch === '}' || ch === ')') depth = Math.max(0, depth - 1);
  }
  if (deepest > LIMITS.depth) p.push({ code: 'C_TOO_DEEP', offset: 0, error: true, vars: { max: String(LIMITS.depth) } });
  return p;
}

/**
 * `@br(2)` was "two lines down" until jpFun 1.0; it is now the space above the next line, 2 points: the lines run into
 * each other. A small plain number in @br() is that old habit: say so (a warning; a real gap has a unit, or is larger).
 */
export function oldBreakNumbers(source: string): PrepProblem[] {
  return [...notesOnly(source).matchAll(/@br\s*\(\s*(\d+(?:\.\d+)?)\s*[,)]/g)]
    .filter((m) => Number(m[1]) <= 4)
    .map((m) => ({ code: 'C_BR_NUMBER', offset: m.index!, error: false, vars: { value: m[1] } }));
}

/** Bar lines in the notes (|, ||, |||, |:, :|, :|:), with where they end. */
function barTokens(notes: string): { start: number; end: number }[] {
  return [...notes.matchAll(/:?\|+:?/g)].map((m) => ({ start: m.index!, end: m.index! + m[0].length }));
}

// ---------------------------------------------------------------- 3. a new line every 4 bars when none is asked for

export const AUTO_BARS_PER_LINE = 4;

/**
 * jpFun puts everything on one line until it is told otherwise (@br()). When the melody has no @br(), no new page and
 * one part (one N:), and more than 6 bars, start a new line after every 4th bar line — not where a held note (-) carries
 * on, nor after the last. Returns the text to draw and where @br() went (offsets in the original).
 */
export function autoBreak(source: string): { text: string; at: number[] } {
  const notes = notesOnly(source);
  // (the first @page() sets the page; a second one starts a new page)
  if (/@br\b/.test(notes) || (notes.match(/@page\s*\(/g) ?? []).length > 1 || (notes.match(/(^|\n)\s*N(\([^)\n]*\))?\s*:/g) ?? []).length !== 1) return { text: source, at: [] };
  const bars = barTokens(notes);
  if (bars.length <= 6) return { text: source, at: [] };
  const at: number[] = [];
  let count = 0;
  for (let i = 0; i < bars.length - 1; i++) {
    count++;
    if (count < AUTO_BARS_PER_LINE) continue;
    // a held note going on past the bar line: wait for the next bar line
    if (/^\s*-/.test(notes.slice(bars[i].end, bars[i].end + 8))) continue;
    // a line of words never starts right here (the bar is inside the notes)
    at.push(bars[i].end);
    count = 0;
  }
  let text = '';
  let last = 0;
  for (const a of at) {
    text += source.slice(last, a) + ' @br()';
    last = a;
  }
  return { text: text + source.slice(last), at };
}

/** An offset in the text that was drawn → the same place in what the person typed. */
export function originalOffset(offset: number, at: number[]): number {
  let shift = 0;
  for (const a of at) {
    if (a + shift >= offset) break;
    shift += ' @br()'.length;
  }
  return Math.max(0, offset - shift);
}

// ---------------------------------------------------------------- 4. words left over, and words under rests and held beats

interface Run { text?: string }
interface LyricLine { name: string; tokens: (Run[] | null)[] }
interface Span { start: number; end: number }
interface Region { runs?: Run[]; x?: number; w?: number; y?: number; h?: number; line?: number; sourceSpan?: Span }
interface LaidOut {
  ast?: { name?: string; lyrics?: LyricLine[]; lyricSources?: ({ span?: Span | null } | undefined)[]; constructor?: unknown };
  box?: { x: number; y: number; h: number };
  ports?: { lyric?: { x: number } };
}
/** The parts of jpFun's compileScore result read here (only these are typed; jpFun 1.4.0). */
type Layout = { objects?: LaidOut[]; attachments?: { kind?: string; regions?: Region[] }[]; lineOf?: (o: unknown) => number };
type Compiled = { layout?: Layout; lowering?: { astToTemporal?: Map<NonNullable<LaidOut['ast']>, unknown> } };

const textOf = (runs: Run[] | null | undefined) => (runs ?? []).map((r) => r.text ?? '').join('');
const lineOfObject = (l: Layout, o: unknown) => {
  try {
    return l.lineOf?.(o) ?? 0;
  } catch {
    return 0;
  }
};
/** Is this laid-out object a held beat (jpFun's @dash, written -)? */
const isHeld = (o: LaidOut) => !!(o.ast?.constructor as { def?: { name?: string[] } } | undefined)?.def?.name?.includes('dash');

/**
 * The words jpFun drew, each with the L: line it came from (0 = the first), and the L: lines of the one part — null when
 * there are several parts (which words went where can't be told from here).
 */
function drawnWords(compiled: unknown): { lyrics: LyricLine[]; words: { region: Region; text: string; row: number }[] } | null {
  const l = (compiled as Compiled).layout ?? {};
  // the parts with words (jpFun's @voice nodes: each N: with its L: lines)
  const voices = [...((compiled as Compiled).lowering?.astToTemporal?.keys() ?? [])].filter((a) => Array.isArray(a?.lyrics) && a.lyrics.length);
  if (voices.length !== 1) return null;
  const voice = voices[0]!;
  // a word knows where it was typed (the stanza's name before the line, which jpFun draws too, does not)
  const regions = (l.attachments ?? []).filter((a) => a.kind === 'lyrics').flatMap((a) => a.regions ?? [])
    .filter((g) => g.sourceSpan && g.y != null && textOf(g.runs).trim());
  const sources = voice.lyricSources ?? [];
  const rowBySource = (g: Region) => sources.findIndex((src) => src?.span && g.sourceSpan!.start >= src.span.start && g.sourceSpan!.start <= src.span.end);
  // otherwise: within each line of music, the rows of words top to bottom are the L: lines in order
  const ys = new Map<number, number[]>();
  for (const g of regions) ys.set(g.line ?? 0, [...new Set([...(ys.get(g.line ?? 0) ?? []), Math.round(g.y!)])].sort((a, b) => a - b));
  const words = regions.map((g) => {
    const row = rowBySource(g);
    return { region: g, text: textOf(g.runs), row: row >= 0 ? row : ys.get(g.line ?? 0)!.indexOf(Math.round(g.y!)) };
  });
  return { lyrics: voice.lyrics!, words };
}

/** Where each L: line starts in the source (at its L). */
const lyricLineOffsets = (source: string) => [...source.matchAll(/^\s*L(\([^)\n]*\))?\s*:/gm)].map((m) => m.index! + m[0].indexOf('L'));

/**
 * Compare each line of words with what jpFun placed under the notes; a line with words left over gets a problem at its
 * L: line (offset in what was typed). `compiled` is jpFun's compileScore result.
 */
export function leftoverWords(compiled: unknown, source: string): PrepProblem[] {
  const drawn = drawnWords(compiled);
  if (!drawn) return [];
  const placed: number[] = [];
  for (const w of drawn.words) placed[w.row] = (placed[w.row] ?? 0) + 1;
  const lyricLines = lyricLineOffsets(source);
  const out: PrepProblem[] = [];
  drawn.lyrics.forEach((l, i) => {
    const words = l.tokens.map(textOf).filter((t) => t.trim());
    const got = placed[i] ?? 0;
    if (words.length > got) {
      out.push({ code: 'C_WORDS_LEFT_OVER', offset: lyricLines[i] ?? 0, error: false, vars: { count: String(words.length - got), first: words[got] ?? '' } });
    }
  });
  return out;
}

/**
 * jpFun gives a rest (0) a word, like a note (0.21.1), and from jpFun 1.x a held beat (-) too (0.21.6): a line of words
 * that doesn't leave it empty with {} runs one place early after each. A word drawn under a rest or a held beat gets a
 * problem at its L: line, with the first such word. jpFun centres each word on its note's (rest's, held beat's) lyric
 * point and widens the spacing rather than move a word; punctuation before or after a word hangs out to the side (a few
 * points, notes are 25 or more apart). So a word belongs to the one nearest it on its line — and only when that one is
 * clearly nearest, so an unclear case says nothing. A line of words that spreads a word over several notes itself
 * (`{word@@}`, drawn from the first of them) is left alone.
 */
export function wordsOffNotes(compiled: unknown, source: string): PrepProblem[] {
  const drawn = drawnWords(compiled);
  if (!drawn) return [];
  const l = (compiled as Compiled).layout ?? {};
  const slots = (l.objects ?? [])
    .filter((o) => o.box && o.ports?.lyric)
    .map((o) => ({ kind: isHeld(o) ? 'held' as const : o.ast?.name === '0' ? 'rest' as const : 'note' as const, line: lineOfObject(l, o), x: o.box!.x + o.ports!.lyric!.x }));
  type Found = { first: string; count: number; x: number; line: number };
  const under = { rest: [] as Found[], held: [] as Found[] };
  for (const { region: g, text, row } of drawn.words) {
    if (g.x == null || g.w == null || drawn.lyrics[row]?.tokens.includes(null)) continue;
    const x = g.x + g.w / 2;
    const line = g.line ?? 0;
    const [near, next] = slots.filter((o) => o.line === line).map((o) => ({ ...o, d: Math.abs(o.x - x) })).sort((a, b) => a.d - b.d);
    if (!near || near.kind === 'note' || (next && next.d < 2 * near.d)) continue;
    const u = (under[near.kind][row] ??= { first: text, count: 0, x, line });
    u.count++;
    // the first in the music, whatever order jpFun lists them in
    if (line < u.line || (line === u.line && x < u.x)) Object.assign(u, { first: text, x, line });
  }
  const lyricLines = lyricLineOffsets(source);
  const out: PrepProblem[] = [];
  for (const [kind, code] of [['rest', 'C_WORDS_UNDER_REST'], ['held', 'C_WORDS_UNDER_HELD']] as const) {
    under[kind].forEach((u, i) => {
      if (u) out.push({ code, offset: lyricLines[i] ?? 0, error: false, vars: { count: String(u.count), first: u.first } });
    });
  }
  return out.sort((a, b) => a.offset - b.offset);
}

/** A drawn melody taller than this many lines is refused (a hymn has a handful). */
export const tooManyLines = (lineCount: number): PrepProblem | null =>
  lineCount > LIMITS.lines ? { code: 'C_TOO_MANY_LINES', offset: 0, error: true, vars: { value: String(lineCount), max: String(LIMITS.lines) } } : null;

// ---------------------------------------------------------------- all of it, around jpFun

/** What jpFun is asked for (the module, passed in so this file needs no import of it). */
export interface JpFunLike {
  compileScore: (source: string, options?: Record<string, unknown>) => { diagnostics: Diag[]; layout: { diagnostics: Diag[]; lineCount: number } };
  renderLayoutPagesToSvg: (layout: never, options?: Record<string, unknown>) => string[];
  ErrorDiagnostic: abstract new (...a: never[]) => unknown;
}
/** A jpFun problem; one it stops at is thrown, carrying those it met before (`diagnostics`, itself last; jpFun 1.4.0). */
type Diag = { code?: string; message?: string; span?: { start: number }; params?: Record<string, string>; diagnostics?: readonly Diag[] };

/**
 * The size of a note, in jpFun's points, when the melody doesn't set its own (@set(fontsize=…)). jpFun 0.8.0 drew at 22;
 * 1.x draws at 18. Canon keeps 22, so the melodies a church has typed — their line breaks, the slides and the bulletin
 * made to fit them — look as they did.
 */
export const NOTE_SIZE = 22;

export interface MelodyProblem {
  code: string;
  error: boolean;
  line: number;
  column: number;
  /** jpFun's own message (Chinese); empty for Canon's own problems */
  message: string;
  /** the details for Canon's words (C_ codes; jpFun's from its params) */
  vars?: Record<string, string>;
}

export interface MelodyResult {
  /** SVG pages (only when asked to draw, and when it could be drawn) */
  svgs: string[];
  problems: MelodyProblem[];
  /** Chinese-keyboard characters that were read as notation (e.g. "，" as ",") */
  changed: string[];
  /** where Canon started new lines itself (no @br() in the melody) */
  autoBreaks: number;
  lineCount: number;
  /** each music line's top and bottom on the (first) page, notes and words together — for cropping (0.21.3) */
  lines?: LineBox[];
}

const lineCol = (source: string, offset: number) => {
  const before = source.slice(0, offset);
  const line = before.split('\n').length;
  return { line, column: offset - before.lastIndexOf('\n') };
};

/**
 * Check — and draw when `draw` — a melody, the same way everywhere: Chinese-keyboard punctuation read as notation, what
 * is too much refused, new lines every 4 bars when the melody has none, jpFun's problems de-duplicated, and words left
 * over found. Problem positions are in the text as typed.
 */
export function runJianpu(jp: JpFunLike, source: string, o: { draw: boolean; compileOptions?: Record<string, unknown>; svgOptions?: Record<string, unknown> }): MelodyResult {
  const { text: normal, changed } = normalizeJianpu(source);
  const at = (offset: number, code: string, error: boolean, message = '', vars?: Record<string, string>): MelodyProblem => ({ code, error, message, vars, ...lineCol(source, offset) });
  const guarded = guardJianpu(normal);
  if (guarded.length) return { svgs: [], problems: guarded.map((g) => at(g.offset, g.code, g.error, '', g.vars)), changed, autoBreaks: 0, lineCount: 0 };
  const wrapped = autoBreak(normal);
  const problems: MelodyProblem[] = [];
  if (wrapped.at.length) problems.push(at(0, 'C_AUTO_BREAKS', false, '', { bars: String(AUTO_BARS_PER_LINE) }));
  for (const b of oldBreakNumbers(normal)) problems.push(at(b.offset, b.code, b.error, '', b.vars));
  const seen = new Set<string>();
  const add = (d: Diag, error: boolean, fallback = '') => {
    const k = `${d.code} ${d.span?.start} ${d.message}`;
    if (seen.has(k)) return;
    seen.add(k);
    problems.push(at(originalOffset(d.span?.start ?? 0, wrapped.at), d.code ?? 'E_UNKNOWN', error, d.message ?? fallback, jpFunVars(d.params)));
  };
  try {
    const r = jp.compileScore(wrapped.text, { variables: { fontsize: NOTE_SIZE }, ...o.compileOptions });
    for (const d of [...r.diagnostics, ...r.layout.diagnostics]) add(d, d instanceof jp.ErrorDiagnostic);
    const tall = tooManyLines(r.layout.lineCount);
    if (tall) return { svgs: [], problems: [...problems, at(0, tall.code, true, '', tall.vars)], changed, autoBreaks: wrapped.at.length, lineCount: r.layout.lineCount };
    for (const w of [...wordsOffNotes(r, normal), ...leftoverWords(r, normal)]) problems.push(at(w.offset, w.code, w.error, '', w.vars));
    const svgs = o.draw ? jp.renderLayoutPagesToSvg(r.layout as never, o.svgOptions ?? {}) : [];
    return { svgs, problems, changed, autoBreaks: wrapped.at.length, lineCount: r.layout.lineCount, ...(o.draw ? { lines: lineBoxes(r.layout) } : {}) };
  } catch (e) {
    // jpFun stops at the first error it can't get past, and throws it — with the problems it met before it
    const d = e as Diag;
    for (const before of d.diagnostics ?? []) if (before !== d) add(before, before instanceof jp.ErrorDiagnostic);
    add(d, true, String(e));
    return { svgs: [], problems, changed, autoBreaks: wrapped.at.length, lineCount: 0 };
  }
}

// ---------------------------------------------------------------- 0.21.3: a stanza's melody, and part of a drawing

/** Languages written in Chinese characters (a line of words with them is for these). */
const CJK_LANGS = new Set(['zh', 'zh-Hant', 'ja', 'ko']);
export const isCjkLang = (l: string) => CJK_LANGS.has(l);
const HAS_CJK = /[\u3400-\u9fff\uf900-\ufaff\u3040-\u30ff\uac00-\ud7af]/;
const LYRIC_LINE = /^(\s*L)(\(([^)\n]*)\))?(\s*[:：])(.*)$/;

/**
 * The melody with only the lines of words for some stanzas and languages (the slides: one stanza; the bulletin: the
 * stanzas sung). A line named after a stanza — `L(1):`, `L(R):` — goes with that stanza; an unnamed `L:` with every
 * stanza. A line with Chinese (or other CJK) characters is for a CJK language, any other line for the rest. With
 * `keepNames: false` the names are taken off, so jpFun doesn't print the stanza number (a slide shows it already).
 */
export function selectLyrics(source: string, o: { labels?: string[]; langs?: string[]; keepNames?: boolean } = {}): string {
  const labels = o.labels ? new Set(o.labels.map((l) => l.trim().toUpperCase())) : null;
  const langs = o.langs ?? [];
  const wantCjk = !langs.length || langs.some((l) => CJK_LANGS.has(l));
  const wantOther = !langs.length || langs.some((l) => !CJK_LANGS.has(l));
  return source.split('\n').flatMap((line) => {
    const m = LYRIC_LINE.exec(line);
    if (!m) return [line];
    const name = (m[3] ?? '').trim().split(/[\s.]/)[0].toUpperCase();
    if (name && labels && !labels.has(name)) return [];
    if (HAS_CJK.test(m[5]) ? !wantCjk : !wantOther) return [];
    return [o.keepNames === false && m[2] ? `${m[1]}${m[4]}${m[5]}` : line];
  }).join('\n');
}

/**
 * The languages (of those shown, in their order) whose words for a stanza are under the melody's notes: a slide need not
 * show them again (0.21.6). A line named after the stanza counts; an unnamed `L:` only when the song has one stanza
 * (`only`), since in a longer song it is the same words under every stanza. A line with Chinese (or other CJK)
 * characters is the first CJK language's, any other line the first other language's — as selectLyrics shows them.
 */
export function lyricLangs(source: string, label: string, langs: string[], only = false): string[] {
  const want = label.trim().toUpperCase();
  let cjk = false;
  let other = false;
  for (const line of source.split('\n')) {
    const m = LYRIC_LINE.exec(line);
    if (!m || !m[5].trim()) continue;
    const name = (m[3] ?? '').trim().split(/[\s.]/)[0].toUpperCase();
    if (name ? name !== want : !only) continue;
    if (HAS_CJK.test(m[5])) cjk = true;
    else other = true;
  }
  const first = (isCjk: boolean) => langs.find((l) => CJK_LANGS.has(l) === isCjk);
  return [cjk ? first(true) : undefined, other ? first(false) : undefined].filter((l): l is string => !!l);
}

/**
 * A melody as one page, for the pictures on the slides, in the bulletin and in the downloads (0.21.9). jpFun starts a
 * new page at each @page() after the first; the pictures showed only the first page, so a melody's later lines (and
 * their words) were lost. The first @page() before the notes (it sets the page's size) is kept, any other before them
 * taken out; one among the notes becomes a new line, @br(). Only in the notes: not in the words or quoted text. The melody as saved is not changed.
 */
export function onePage(source: string): string {
  const notes = notesOnly(source);
  const label = /(^|\n)\s*N(\([^)\n]*\))?\s*:\s*\{?/.exec(notes);
  const start = label ? label.index + label[0].length : Infinity;
  let out = '';
  let last = 0;
  let kept = false;
  for (const m of notes.matchAll(/@page\s*\([^)]*\)/g)) {
    // among the notes once a note has been written; before them it sets the page (the first is kept: its size)
    const among = m.index! > start && /[0-7]/.test(notes.slice(start, m.index));
    const keep: boolean = !among && !kept;
    kept ||= keep;
    out += source.slice(last, m.index) + (among ? '@br()' : keep ? m[0] : '');
    last = m.index! + m[0].length;
  }
  return out + source.slice(last);
}

export interface LineBox { top: number; bottom: number }

/** Each music line's top and bottom: everything placed on it, notes and words (jpFun's layout objects and regions). */
export function lineBoxes(layout: unknown): LineBox[] {
  const l = layout as Layout;
  const out: LineBox[] = [];
  const add = (line: number | undefined, y: number | undefined, h: number | undefined) => {
    if (line == null || y == null || h == null || !Number.isFinite(y)) return;
    const b = (out[line] ??= { top: y, bottom: y + h });
    b.top = Math.min(b.top, y);
    b.bottom = Math.max(b.bottom, y + h);
  };
  for (const o of l.objects ?? []) if (o.box) add(lineOfObject(l, o), o.box.y, o.box.h);
  for (const a of l.attachments ?? []) for (const g of a.regions ?? []) add(g.line, g.y, g.h);
  return out.filter(Boolean);
}

/** Which music lines one of `parts` slides shows (a long stanza over several slides), in order. */
export function partLines(count: number, part: number, parts: number): [number, number] {
  if (parts <= 1 || count <= 1) return [0, count];
  const from = Math.min(count - 1, Math.floor((part * count) / parts));
  return [from, Math.max(from + 1, Math.min(count, Math.floor(((part + 1) * count) / parts)))];
}

/**
 * Crop a jpFun SVG page to music lines [from, to): the cut falls half-way between neighbouring lines, so octave dots and
 * words stay whole. Returns the SVG with a new viewBox (and width / height to match).
 */
export function cropSvg(svg: string, lines: LineBox[], from: number, to: number): string {
  const vb = /viewBox="([\d.\s-]+)"/.exec(svg)?.[1].trim().split(/\s+/).map(Number);
  if (!vb || vb.length !== 4 || !lines.length || (from <= 0 && to >= lines.length)) return svg;
  const [x, , w, h] = vb;
  const gap = 6;
  const top = from <= 0 ? 0 : (lines[from - 1].bottom + lines[from].top) / 2 - gap / 2;
  const bottom = to >= lines.length ? h : (lines[to - 1].bottom + lines[to].top) / 2 + gap / 2;
  const height = Math.max(1, bottom - top);
  return svg
    .replace(/viewBox="[^"]*"/, `viewBox="${x} ${top.toFixed(2)} ${w} ${height.toFixed(2)}"`)
    .replace(/(<svg[^>]*?)\sheight="[\d.]+"/, `$1 height="${height.toFixed(2)}"`);
}

/** A slide's melody band, as a share of the slide's height (the words fit the rest). */
export const MELODY_BAND = 0.32;

/** Paint a jpFun SVG in another colour (its ink is #000), e.g. a slide template's words colour or `currentColor`. */
export const recolorSvg = (svg: string, color: string) => svg.replace(/(fill|stroke)="#000"/g, `$1="${color}"`);
