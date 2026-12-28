// Numbered notation (jianpu, 0.21.0): a song's melody typed in jpFun's notation (https://github.com/madderscientist/jpFun),
// drawn in the browser. jpFun runs in a worker (jianpu-worker.ts) with a time limit: a melody that takes too long is
// stopped, and the page stays usable. The worker loads on first use, so pages without a melody don't download jpFun.
// What happens around jpFun (Chinese-keyboard punctuation, limits, new lines, words left over) is shared/jianpu-prep.ts.
import { addCredits, clipToView, cropSvg, onePage, partLines, recolorSvg, selectLyrics, type MelodyProblem, type MelodyResult } from '../../shared/jianpu-prep.ts';

export type JianpuProblem = MelodyProblem;
export interface JianpuResult { pages: SVGSVGElement[]; problems: JianpuProblem[]; changed: string[]; autoBreaks: number }

/** How long one melody may take to draw. */
export const DRAW_TIME_LIMIT_MS = 6000;

let worker: Worker | null = null;
let seq = 0;
// one melody at a time: its time limit starts when the worker takes it
let queue: Promise<unknown> = Promise.resolve();

const newWorker = () => new Worker(new URL('./jianpu-worker.ts', import.meta.url), { type: 'module' });

function draw(source: string): Promise<MelodyResult> {
  const id = ++seq;
  return new Promise((resolve) => {
    const w = (worker ??= newWorker());
    const done = (r: MelodyResult) => {
      clearTimeout(timer);
      w.removeEventListener('message', onMessage);
      w.removeEventListener('error', onError);
      resolve(r);
    };
    const failed = (code: string, message = ''): MelodyResult => ({ svgs: [], problems: [{ code, error: true, line: 1, column: 1, message }], changed: [], autoBreaks: 0, lineCount: 0 });
    const onMessage = (e: MessageEvent<{ id: number; result: MelodyResult }>) => { if (e.data.id === id) done(e.data.result); };
    const onError = (e: ErrorEvent) => { worker = null; w.terminate(); done(failed('C_BUG', e.message)); };
    // too long (or out of memory): end this worker; the next melody gets a new one
    const timer = setTimeout(() => { worker = null; w.terminate(); done(failed('C_TOO_SLOW')); }, DRAW_TIME_LIMIT_MS);
    w.addEventListener('message', onMessage);
    w.addEventListener('error', onError);
    w.postMessage({ id, source });
  });
}

/** Draw a melody: one SVG per page (none when it can't be drawn), and its problems by line and column. */
/** One melody at a time through the worker. */
function queued(source: string): Promise<MelodyResult> {
  const next = queue.then(() => draw(source));
  queue = next.catch(() => undefined);
  return next;
}

export function renderJianpu(source: string): Promise<JianpuResult> {
  return queued(source).then((r) => ({
    pages: r.svgs.map(cleanSvg).filter((x): x is SVGSVGElement => !!x),
    problems: r.problems,
    changed: r.changed,
    autoBreaks: r.autoBreaks,
  }));
}

/** A melody ready to place: cleaned SVG markup (ink in `currentColor`) and its height for a width of 1. */
export interface MelodyPicture {
  svg: string;
  ratio: number;
  /** some words had no note left, so they are not in the picture */
  wordsLeftOver: boolean;
  /** the credits are in the picture (else they print below the song) */
  creditsPlaced: boolean;
}
const pictures = new Map<string, Promise<MelodyPicture | null>>();

/**
 * One stanza's (or some stanzas') melody as SVG markup, for the slides and the bulletin (0.21.3): the lines of words for
 * those stanzas and languages only (shared/jianpu-prep.ts selectLyrics), cropped to `part` of `parts` when a stanza
 * is spread over several slides, no background, ink in currentColor. `credits` (the bulletin only) stand beside the key
 * when there is room. null when it can't be drawn.
 */
export function melodyPicture(source: string, sel: { labels?: string[]; langs?: string[]; keepNames?: boolean; part?: number; parts?: number; credits?: string[] }): Promise<MelodyPicture | null> {
  // the whole melody on one page (0.21.9: a second page was lost)
  const text = onePage(selectLyrics(source, sel));
  const key = `${sel.part ?? 0}/${sel.parts ?? 1}${JSON.stringify(sel.credits ?? [])}\n${text}`;
  let p = pictures.get(key);
  if (!p) {
    p = queued(text).then((r) => {
      const svg = r.svgs[0];
      // a picture of part of the melody is no picture: the words stay as text
      if (!svg || r.svgs.length !== 1 || r.problems.some((x) => x.error)) return null;
      const lines = r.lines ?? [];
      const [from, to] = partLines(lines.length, sel.part ?? 0, sel.parts ?? 1);
      const credited = addCredits(svg, r.header, sel.credits ?? []);
      const el = cleanSvg(clipToView(recolorSvg(cropSvg(credited ?? svg, lines, from, to), 'currentColor').replace(/<rect x="0" y="0" width="[\d.]+" height="[\d.]+" fill="#fff"\s*\/>/, '')));
      if (!el) return null;
      const vb = (el.getAttribute('viewBox') ?? '').split(/\s+/).map(Number);
      return { svg: new XMLSerializer().serializeToString(el), ratio: vb.length === 4 && vb[2] ? vb[3] / vb[2] : 0.2, wordsLeftOver: r.problems.some((x) => x.code === 'C_WORDS_LEFT_OVER'), creditsPlaced: credited !== null };
    }, () => null);
    pictures.set(key, p);
    // keep the cache small: the oldest drawings go first
    if (pictures.size > 60) pictures.delete(pictures.keys().next().value!);
  }
  return p;
}

// What a drawn melody may contain. jpFun escapes the text it writes; this keeps anything else out all the same.
const TAGS = new Set(['svg', 'g', 'path', 'line', 'rect', 'circle', 'ellipse', 'polyline', 'polygon', 'text', 'tspan', 'title', 'defs']);

/** Parse jpFun's SVG and keep only drawing: no scripts, event handlers, links or embedded documents. */
function cleanSvg(svg: string): SVGSVGElement | null {
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const root = doc.documentElement;
  if (root.nodeName !== 'svg' || doc.getElementsByTagName('parsererror').length) return null;
  const walk = (el: Element) => {
    for (const child of [...el.children]) {
      if (!TAGS.has(child.localName)) child.remove();
      else walk(child);
    }
    for (const a of [...el.attributes]) {
      if (/^on/i.test(a.name) || /href$/i.test(a.name) || /url\s*\(|javascript:/i.test(a.value)) el.removeAttribute(a.name);
    }
  };
  walk(root);
  // scales to the width it is given (jpFun draws an A4-wide page)
  root.removeAttribute('width');
  root.removeAttribute('height');
  return document.importNode(root, true) as unknown as SVGSVGElement;
}
