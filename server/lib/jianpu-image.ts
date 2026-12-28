// Drawing a melody for the downloads (0.21.3): the Word bulletin and the PowerPoint slides need a picture made on the
// server. jpFun draws the SVG in a worker thread (memory and time limits: server/lib/jianpu-check.ts inWorker); the lines
// of words for the stanzas and languages wanted, the part of the music for this slide, the colour, then resvg turns it
// into a PNG. jpFun writes its notes and words as text, so resvg needs fonts: the computer's own (Windows, Mac), or in
// Docker the Noto CJK and DejaVu fonts the image installs; on another Linux, the fonts it has (0.21.8).
import fs from 'node:fs';
import path from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import { addCredits, cropSvg, hasCjk, isCjkLang, onePage, partLines, recolorSvg, selectLyrics } from '../../shared/jianpu-prep.ts';
import { inWorker } from './jianpu-check.ts';

export interface MelodySelection {
  labels?: string[]; langs?: string[]; keepNames?: boolean; part?: number; parts?: number;
  /** who wrote the words and the music, to stand beside the key (the bulletin; slides don't show them) */
  credits?: string[];
}
export interface MelodyImage {
  /** the SVG as drawn, cropped and coloured (Word shows it; the PNG is its fallback) */
  svg: string;
  png: Buffer;
  /** the drawing's size in its own units (an A4-wide page is 794 wide) */
  width: number;
  height: number;
  /** some words had no note left, so they are not in the picture */
  wordsLeftOver: boolean;
  /** the credits are in the picture (else they print below the song) */
  creditsPlaced: boolean;
}

/** What a computer calls its fonts for the words (Latin and Chinese in one) and for the numbers. */
const FONTS: Record<string, { sans: string; mono: string }> = {
  win32: { sans: 'Microsoft YaHei', mono: 'Consolas' },
  darwin: { sans: 'PingFang SC', mono: 'Menlo' },
};

/** Where Linux keeps fonts (resvg's own search finds none there, not even in Docker: the folders are named). */
const LINUX_FONT_DIRS = ['/usr/share/fonts', '/usr/local/share/fonts', ...(process.env.HOME ? [`${process.env.HOME}/.local/share/fonts`, `${process.env.HOME}/.fonts`] : [])];

/**
 * Fonts a Linux computer may have, best first, by the file that holds them. For the words a Chinese font first (it
 * draws English too); for the numbers a monospace one. The Docker image has the first of each (Noto CJK, DejaVu).
 */
export const LINUX_SANS: { family: string; file: RegExp }[] = [
  { family: 'Noto Sans CJK SC', file: /^NotoSansCJK.*\.(ttc|otf)$/i },
  { family: 'Noto Sans SC', file: /^NotoSansSC.*\.(ttf|otf)$/i },
  { family: 'Source Han Sans SC', file: /^SourceHanSans.*\.(ttc|otf)$/i },
  { family: 'WenQuanYi Micro Hei', file: /^wqy-microhei\.ttc$/i },
  { family: 'WenQuanYi Zen Hei', file: /^wqy-zenhei\.ttc$/i },
  { family: 'Droid Sans Fallback', file: /^DroidSansFallback.*\.ttf$/i },
  { family: 'DejaVu Sans', file: /^DejaVuSans\.ttf$/i },
  { family: 'Liberation Sans', file: /^LiberationSans-Regular\.ttf$/i },
  { family: 'Noto Sans', file: /^NotoSans-Regular\.(ttf|otf)$/i },
  { family: 'FreeSans', file: /^FreeSans\.(ttf|otf)$/i },
];
export const LINUX_MONO: { family: string; file: RegExp }[] = [
  { family: 'DejaVu Sans Mono', file: /^DejaVuSansMono\.ttf$/i },
  { family: 'Liberation Mono', file: /^LiberationMono-Regular\.ttf$/i },
  { family: 'Noto Sans Mono', file: /^NotoSansMono-Regular\.(ttf|otf)$/i },
  { family: 'FreeMono', file: /^FreeMono\.(ttf|otf)$/i },
];

/**
 * The fonts to draw with on Linux, from the font files there are (0.21.8): resvg doesn't fall back well when the font
 * it is told to use is missing — on a computer without Noto CJK the numbers came out blank, a melody of bar lines only.
 * A Chinese font is wanted for Chinese words; without one, English and the numbers still draw. null for either when the
 * computer has none of the fonts listed.
 */
export function pickLinuxFonts(files: string[]): { sans: string | null; mono: string | null } {
  const names = files.map((f) => f.split(/[\\/]/).pop() ?? f);
  const first = (list: { family: string; file: RegExp }[]) => list.find((x) => names.some((n) => x.file.test(n)))?.family ?? null;
  const sans = first(LINUX_SANS);
  const mono = first(LINUX_MONO);
  // a computer with only one kind still draws everything with it
  return { sans: sans ?? mono, mono: mono ?? sans };
}

/** The font files under the given folders (a few levels down, as Linux arranges them). */
export function fontFilesIn(dirs: string[], depth = 4): string[] {
  const out: string[] = [];
  const walk = (dir: string, d: number) => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory() && d > 0) walk(full, d - 1);
      else if (/\.(ttf|otf|ttc)$/i.test(e.name)) out.push(full);
    }
  };
  for (const d of dirs) walk(d, depth);
  return out;
}

function linuxFonts(): { sans: string; mono: string } {
  const picked = pickLinuxFonts(fontFilesIn(LINUX_FONT_DIRS));
  if (!picked.sans || !picked.mono) {
    console.warn('melodies: no fonts found to draw melodies into the Word and PowerPoint downloads; install a Chinese font and a monospace one (on Debian or Ubuntu: apt-get install fonts-noto-cjk fonts-dejavu-core).');
  } else if (!LINUX_SANS.slice(0, 6).some((x) => x.family === picked.sans)) {
    console.warn(`melodies: no Chinese font found, so Chinese words in the downloads' melodies can't be drawn (drawing with ${picked.sans}); install one, e.g. apt-get install fonts-noto-cjk.`);
  }
  return { sans: picked.sans ?? 'Noto Sans CJK SC', mono: picked.mono ?? 'DejaVu Sans Mono' };
}

const fonts = FONTS[process.platform] ?? linuxFonts();

/**
 * Can the server draw words in this language into a melody (0.21.9)? Windows and Mac have Chinese fonts; a Linux
 * computer only when one was found. A language it can't draw is left out of the picture and kept as text.
 */
let cjkFont = !!FONTS[process.platform] || LINUX_SANS.slice(0, 6).some((x) => x.family === fonts.sans);
export const canDrawWords = (lang: string) => cjkFont || !isCjkLang(lang);
/** For tests: as if the server had (or had no) Chinese font. */
export const setChineseFontForTests = (has: boolean) => {
  cjkFont = has;
};

/** How resvg finds the fonts: the computer's own (Windows, Mac); on Linux the folders named, and the fonts found there. */
export const FONT_OPTIONS = {
  loadSystemFonts: true,
  ...(FONTS[process.platform] ? {} : { fontDirs: LINUX_FONT_DIRS }),
  defaultFontFamily: fonts.sans, sansSerifFamily: fonts.sans, monospaceFamily: fonts.mono,
};

const DRAW_TIME_LIMIT_MS = 8000;

export interface DrawOptions {
  /** the ink (default black) */
  color?: string;
  /** the PNG's width in pixels */
  pixelWidth?: number;
  /** jpFun's page width (default its A4 width, 794): wider spaces the notes out */
  pageWidth?: number;
}

/** A melody as a picture, with no background. null when it can't be drawn (an error in the melody, too much, too slow). */
export async function melodyImage(source: string, sel: MelodySelection, o: DrawOptions = {}): Promise<MelodyImage | null> {
  // only the words it can draw; the whole melody on one page (0.21.9)
  let text = onePage(selectLyrics(source, { ...sel, ...(sel.langs ? { langs: sel.langs.filter(canDrawWords) } : {}) }));
  // a wider page spaces the notes out, so close words don't touch (jpFun places each under its note, however long);
  // a melody that sets its own page keeps it
  if (o.pageWidth && !/@page\s*\(/.test(text)) text = `@page(width=${o.pageWidth})\n${text}`;
  const r = await inWorker(text, DRAW_TIME_LIMIT_MS, true);
  const page = r.svgs[0];
  // a picture of part of the melody is no picture: the words stay as text
  if (!page || r.svgs.length !== 1 || r.problems.some((p) => p.error)) return null;
  const lines = r.lines ?? [];
  const [from, to] = partLines(lines.length, sel.part ?? 0, sel.parts ?? 1);
  // (only names this computer has the letters for)
  const credited = sel.credits?.every((c) => cjkFont || !hasCjk(c)) ? addCredits(page, r.header, sel.credits) : null;
  const svg = recolorSvg(cropSvg(credited ?? page, lines, from, to), o.color ?? '#000');
  const vb = /viewBox="([\d.\s-]+)"/.exec(svg)?.[1].trim().split(/\s+/).map(Number) ?? [0, 0, 794, 200];
  try {
    const png = new Resvg(svg, {
      fitTo: { mode: 'width', value: o.pixelWidth ?? 1600 },
      font: FONT_OPTIONS,
    }).render().asPng();
    return { svg, png: Buffer.from(png), width: vb[2], height: vb[3], wordsLeftOver: r.problems.some((p) => p.code === 'C_WORDS_LEFT_OVER'), creditsPlaced: credited !== null };
  } catch (e) {
    console.warn(`melody: could not draw a picture: ${(e as Error).message}`);
    return null;
  }
}

/** One export's pictures, drawn once each (a song sung twice, or the same stanza on two slides). */
export function melodyImages() {
  const cache = new Map<string, Promise<MelodyImage | null>>();
  return (source: string, sel: MelodySelection, o: DrawOptions = {}) => {
    const key = JSON.stringify([source, sel, o]);
    let p = cache.get(key);
    if (!p) cache.set(key, (p = melodyImage(source, sel, o)));
    return p;
  };
}
