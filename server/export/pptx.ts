// PowerPoint (.pptx) slides for a service, built with `pptxgenjs` from the same slide list as the projector
// (shared/slide-model.ts) and styled by the service's slide template: colours, background picture, fonts, text
// size, line spacing, alignment, footer and screen shape (16:9 or 4:3). Custom CSS cannot be carried over.
// PowerPoint does not shrink text to fit when a file is opened, so Canon sizes every text box itself from an
// estimate of how the words wrap; "same text size on every slide" uses one size for the whole deck as on the projector.
import { QR_SIZE_IN } from '../../shared/slide-theme.ts';
import PptxGenJS from 'pptxgenjs';
import type { L10n, Lang } from '../../shared/types.ts';
import type { RenderedService, RenderedSlideBlock } from '../../shared/render-types.ts';
import { buildSlides, withMelodyWords, type SlideDef } from '../../shared/slide-model.ts';
import { biParts, biText, dateIn } from '../../shared/output-labels.ts';
import { postureL10n, speakerLabel } from '../../shared/labels.ts';
import { langInfo } from '../../shared/languages.ts';
import { blockImageKey } from '../../shared/presentation.ts';
import { DEFAULT_THEME_VARS, type FontScript, type SlideThemeVars } from '../../shared/slide-theme.ts';
import { pickFont, SYSTEM_UI_FONT, type FontSystem } from '../../shared/slide-fonts.ts';
import { assetRow, getTheme, qrPng } from '../repo/presentation.ts';
import { serviceMelodies } from '../repo/melodies.ts';
import { canDrawWords, melodyImages, type MelodyImage } from '../lib/jianpu-image.ts';
import { MELODY_BAND } from '../../shared/jianpu-prep.ts';

type TextProps = PptxGenJS.TextProps;

/** Slide width in inches per screen shape; the height is always 7.5 in. */
const SHAPES = { '16:9': { w: 13.333, layout: 'LAYOUT_WIDE' }, '4:3': { w: 10, layout: 'LAYOUT_4x3' } } as const;
const H = 7.5;
/** Largest text per slide type in points (the projector's sizes: 1920 px wide = 960 pt). */
const MAX_PT: Record<SlideDef['type'], number> = { title: 56, section: 56, sermon: 52, item: 50, lyrics: 40, scripture: 32, text: 34, blocks: 28, image: 28 };
const MIN_PT = 12;

const hex = (c: string) => c.replace('#', '').slice(0, 6).toUpperCase();

function scriptOf(lang: Lang): FontScript {
  if (lang === 'zh-Hant') return 'tc';
  if (lang === 'zh' || lang.startsWith('zh')) return 'sc';
  return langInfo(lang).cjk || ['ta', 'ko', 'ja', 'th', 'hi'].includes(lang) ? 'other' : 'latin';
}

/** The template's font for a language that the system showing the file has ('' = Canon's default there). */
const fontFor = (system: FontSystem) => (v: SlideThemeVars, lang: Lang): string => pickFont(v[`font_${scriptOf(lang)}`], scriptOf(lang), system);

// ---------------------------------------------------------------- fitting text

/** Rough width of a string in ems: CJK characters are square, Latin letters about half as wide. */
function ems(text: string): number {
  let w = 0;
  for (const ch of text) {
    const c = ch.codePointAt(0)!;
    if (c >= 0x2e80 && c <= 0xffef) w += 1;
    else if (ch === ' ') w += 0.28;
    else if (/[A-Z]/.test(ch)) w += 0.66;
    else w += 0.52;
  }
  return w;
}

/** A paragraph to fit: its text, its size relative to the base size, and whether it is a gap between languages. */
interface Para { text: string; rel: number }

/** Does the text fit a box of w × h inches at `pt` points? */
function fits(paras: Para[], pt: number, w: number, h: number, lineHeight: number): boolean {
  let height = 0;
  for (const p of paras) {
    const size = pt * p.rel;
    const perLine = (w * 72) / size; // ems per line
    const lines = p.text ? p.text.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(ems(l) / perLine)), 0) : 1;
    height += (lines * size * lineHeight) / 72;
  }
  return height <= h * 0.94;
}

function fitSize(paras: Para[], max: number, w: number, h: number, lineHeight: number): number {
  for (let pt = Math.round(max); pt > MIN_PT; pt--) if (fits(paras, pt, w, h, lineHeight)) return pt;
  return MIN_PT;
}

// ---------------------------------------------------------------- pictures

/** Pixel size of a PNG / JPEG (null for other formats). */
function imageSize(b: Buffer): { w: number; h: number } | null {
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) return null;
      const marker = b[i + 1];
      const len = b.readUInt16BE(i + 2);
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { w: b.readUInt16BE(i + 7), h: b.readUInt16BE(i + 5) };
      i += 2 + len;
    }
  }
  if (b.length > 30 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') {
    const kind = b.toString('ascii', 12, 16);
    if (kind === 'VP8X') return { w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3) };
    if (kind === 'VP8 ') return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
    if (kind === 'VP8L') {
      const bits = b.readUInt32LE(21);
      return { w: 1 + (bits & 0x3fff), h: 1 + ((bits >> 14) & 0x3fff) };
    }
  }
  return null;
}

const dataUri = (mime: string, data: Uint8Array) => `${mime || 'image/png'};base64,${Buffer.from(data).toString('base64')}`;

// ---------------------------------------------------------------- the deck

/** The slide template in effect for a service (its vars), falling back to Canon's dark default. */
function themeVars(r: RenderedService): { vars: SlideThemeVars; id: number | null } {
  try {
    if (r.slide_theme_id) return { vars: { ...DEFAULT_THEME_VARS, ...getTheme(r.slide_theme_id).vars }, id: r.slide_theme_id };
  } catch {
    /* template deleted: the default */
  }
  return { vars: DEFAULT_THEME_VARS, id: null };
}

/** system: the computer that will show the file — 'windows' (PowerPoint, default) or 'mac' (Keynote opens it). */
export async function servicePptx(r: RenderedService, opts: { langs?: Lang[]; system?: FontSystem } = {}): Promise<Buffer> {
  const font = fontFor(opts.system ?? 'windows');
  const UI_FONT = SYSTEM_UI_FONT[opts.system ?? 'windows'];
  const langs: Lang[] = opts.langs?.length ? opts.langs : r.languages.length ? r.languages : ['en'];
  const { vars: v, id: themeId } = themeVars(r);
  const shape = SHAPES[v.aspect === '4:3' ? '4:3' : '16:9'];
  const W = shape.w;
  // songs' melodies above their stanzas (0.21.3; the template's show_melody)
  const melodies = v.show_melody ? serviceMelodies(r.id) : {};
  const built = buildSlides(r, langs, v, melodies);
  // the melodies, drawn once each (as on the projector: in the words' colour, no background)
  const draw = melodyImages();
  const melodyPics = await Promise.all(built.map((s) => (s.melody && melodies[s.melody.song]
    ? draw(melodies[s.melody.song], { labels: [s.melody.label], langs, keepNames: false, part: s.melody.part, parts: s.melody.parts }, { color: `#${hex(v.fg)}`, pixelWidth: 2400, pageWidth: 1100 })
    : Promise.resolve(null))));
  // the words under a drawn melody's notes are not shown again below it (0.21.6) — only those the server could draw
  // (0.21.9: without a Chinese font, Chinese words stay as text)
  const slides = built.map((s, i) => (melodyPics[i] ? withMelodyWords(s, canDrawWords) : s));
  const accent = hex(v.accent_from_season && r.season.color ? r.season.color : v.accent);
  const align = v.align === 'left' ? 'left' : 'center';

  const pptx = new PptxGenJS();
  pptx.layout = shape.layout;
  pptx.title = biText(r.title, langs.slice(0, 1)) || 'Service';
  pptx.company = biText(r.church.name, langs.slice(0, 1));
  pptx.author = 'Canon';

  // background: colour, picture (cover / contain / tile ≈ cover) and the fade over it
  const bgAsset = themeId && v.bg_image ? assetRow(`slide-theme-${themeId}-bg`) : undefined;
  const bgBuf = bgAsset?.data?.length ? Buffer.from(bgAsset.data) : null;
  const bgSize = bgBuf ? imageSize(bgBuf) : null;
  const objects: PptxGenJS.SlideMasterProps['objects'] = [];
  if (bgBuf && bgAsset) {
    if (bgSize) {
      const s = v.bg_fit === 'contain' ? Math.min(W / bgSize.w, H / bgSize.h) : Math.max(W / bgSize.w, H / bgSize.h);
      const w = bgSize.w * s;
      const h = bgSize.h * s;
      objects.push({ image: { x: (W - w) / 2, y: (H - h) / 2, w, h, data: dataUri(bgAsset.mime, bgBuf) } });
    } else {
      objects.push({ image: { x: 0, y: 0, w: W, h: H, data: dataUri(bgAsset.mime, bgBuf) } });
    }
    if (v.bg_dim > 0) objects.push({ rect: { x: 0, y: 0, w: W, h: H, fill: { color: hex(v.bg), transparency: Math.round((1 - v.bg_dim) * 100) } } });
  }
  pptx.defineSlideMaster({ title: 'CANON', background: { color: hex(v.bg) }, objects });

  // geometry: heading band, body box, footer band
  const padX = W * 0.0625;
  const body = { x: padX, y: 1.0, w: W - 2 * padX, h: H - 1.0 - 0.75 };
  const lh = v.line_height;
  // a slide with a melody: the melody in a band at the top of the body, the words below it
  // (with every word under its notes, the melody has the body to itself)
  const bandOf = (s: SlideDef) => (s.lines || s.verses ? H * MELODY_BAND : body.h);
  const bodyOf = (s: SlideDef) => (s.melody ? { ...body, y: body.y + bandOf(s), h: body.h - bandOf(s) } : body);

  // a language's own size against the others (slide template → Fonts)
  const k = (l: Lang) => v.lang_scale?.[l] ?? 1;
  const sized = (pt: number, l: Lang) => (k(l) === 1 ? {} : { fontSize: Math.round(pt * k(l)) });
  const bodyParas = (s: SlideDef): Para[] => {
    const out: Para[] = [];
    const present = langs.filter((l) => (s.lines?.[l]?.length ?? 0) + (s.verses?.[l]?.length ?? 0) > 0);
    present.forEach((l, i) => {
      if (i > 0) out.push({ text: '', rel: 0.45 });
      if (s.lines?.[l]) for (const ln of s.lines[l]!) out.push({ text: (s.speakers && ln.who ? speakerLabel(ln.who, l) + ' ' : '') + ln.text, rel: k(l) });
      if (s.verses?.[l]) out.push({ text: s.verses[l]!.map((x) => `${x.n} ${x.text}`).join(' '), rel: k(l) });
    });
    return out;
  };
  const titleParas = (s: SlideDef): Para[] => [
    ...biParts(s.big, langs).map((p) => ({ text: p.text, rel: k(p.lang) })),
    ...(s.sub ? biParts(s.sub, langs).map((p) => ({ text: p.text, rel: 0.55 * k(p.lang) })) : []),
    ...(s.meta ?? []).map((m) => ({ text: m, rel: 0.4 })),
    ...(s.type === 'title' ? langs.map(() => ({ text: 'date', rel: 0.4 })) : []),
  ];

  // one size for every hymn, reading and liturgy slide (the fullest one decides), as on the projector
  const fitted = slides.map((s) => {
    const max = MAX_PT[s.type] * v.scale;
    if (s.lines || s.verses) return fitSize(bodyParas(s), max, body.w, bodyOf(s).h, lh);
    if (s.blocks) return max;
    return fitSize(titleParas(s), max, body.w, body.h, 1.15);
  });
  const isBody = (s: SlideDef) => s.type === 'lyrics' || s.type === 'scripture' || s.type === 'text';
  const bodySizes = slides.map((s, i) => (isBody(s) ? fitted[i] : Infinity)).filter(Number.isFinite);
  const deck = v.uniform_size && bodySizes.length ? Math.max(Math.min(...bodySizes), MAX_PT.text * v.scale * 0.6) : null;

  // pictures for QR codes / picture blocks, made once
  const blockImg = new Map<number, string>();
  for (const b of slides.flatMap((s) => [...(s.blocks ?? []), ...(s.corner ? [s.corner] : [])])) {
    if (blockImg.has(b.id)) continue;
    if (b.kind === 'qr' && b.value) {
      const png = await qrPng(b.value).catch(() => null);
      if (png) blockImg.set(b.id, dataUri('image/png', png));
    } else if (b.kind === 'image' && b.has_image) {
      const a = assetRow(blockImageKey(b.id));
      if (a?.data?.length) blockImg.set(b.id, dataUri(a.mime, a.data));
    }
  }
  const logo = r.has_logo ? assetRow('logo') : undefined;
  const itemBgs = new Map<number, { data: string; size: { w: number; h: number } | null } | null>();
  const itemBg = (id: number) => {
    if (!itemBgs.has(id)) {
      const a = assetRow(`slide-bg-${id}`);
      itemBgs.set(id, a?.data?.length ? { data: dataUri(a.mime, a.data), size: imageSize(Buffer.from(a.data)) } : null);
    }
    return itemBgs.get(id)!;
  };
  // Library → Images (0.19.10): a picture on a slide of its own
  const pictures = new Map<number, { data: string; size: { w: number; h: number } | null } | null>();
  const picture = (id: number) => {
    if (!pictures.has(id)) {
      const a = assetRow(`image-${id}`);
      pictures.set(id, a?.data?.length ? { data: dataUri(a.mime, a.data), size: imageSize(Buffer.from(a.data)) } : null);
    }
    return pictures.get(id)!;
  };


  slides.forEach((s, i) => {
    const sl = pptx.addSlide({ masterName: 'CANON' });
    // a picture: the whole picture on the template's background, or filling the slide (its edges cut off)
    if (s.type === 'image' && s.image) {
      const p = picture(s.image.id);
      if (p?.size) {
        const k = s.image.fit === 'cover' ? Math.max(W / p.size.w, H / p.size.h) : Math.min(W / p.size.w, H / p.size.h);
        sl.addImage({ data: p.data, x: (W - p.size.w * k) / 2, y: (H - p.size.h * k) / 2, w: p.size.w * k, h: p.size.h * k });
      } else if (p) {
        sl.addImage({ data: p.data, x: 0, y: 0, w: W, h: H });
      }
      return;
    }
    // an item's own background picture covers the template's, faded with the background colour
    const own = s.bg ? itemBg(s.bg.id) : null;
    if (own) {
      sl.addShape('rect', { x: 0, y: 0, w: W, h: H, fill: { color: hex(v.bg) }, line: { color: hex(v.bg) } });
      if (own.size) {
        const k = Math.max(W / own.size.w, H / own.size.h);
        sl.addImage({ data: own.data, x: (W - own.size.w * k) / 2, y: (H - own.size.h * k) / 2, w: own.size.w * k, h: own.size.h * k });
      } else {
        sl.addImage({ data: own.data, x: 0, y: 0, w: W, h: H });
      }
      sl.addShape('rect', { x: 0, y: 0, w: W, h: H, fill: { color: hex(v.bg), transparency: Math.round((1 - Math.max(v.bg_dim, 0.3)) * 100) }, line: { type: 'none' } });
    }
    const run = (text: string, lang: Lang, o: TextProps['options'] = {}): TextProps => ({ text, options: { fontFace: font(v, lang), lang: langInfo(lang).htmlLang, ...o } });

    // heading band: small item heading, stanza label, posture cue
    const head: TextProps[] = [];
    if (s.heading) head.push({ text: biText(s.heading, langs, '  ·  '), options: { color: accent } });
    if (s.label) head.push({ text: `   ${biText(s.label, langs, ' ')}`, options: { color: accent, bold: true } });
    if (s.cont && s.type === 'lyrics' && !s.label) head.push({ text: '   …', options: { color: accent } });
    if (head.length) sl.addText(head, { x: padX, y: 0.3, w: body.w * (s.posture && v.show_posture ? 0.75 : 1), h: 0.55, fontFace: UI_FONT, fontSize: 15, align: v.align === 'left' ? 'left' : 'center', valign: 'middle' });
    if (s.posture && v.show_posture) {
      sl.addText(biText(postureL10n(s.posture, langs), langs, ' · '), { x: padX + body.w * 0.75, y: 0.3, w: body.w * 0.25, h: 0.55, fontFace: UI_FONT, fontSize: 15, bold: true, color: accent, align: 'right', valign: 'middle' });
    }

    // a stanza's melody, centred in its band
    const pic: MelodyImage | null = melodyPics[i];
    if (pic) {
      const band = bandOf(s);
      const k = Math.min(body.w / pic.width, (band - 0.1) / pic.height);
      const w = pic.width * k;
      const h = pic.height * k;
      sl.addImage({ data: `image/png;base64,${pic.png.toString('base64')}`, x: body.x + (body.w - w) / 2, y: body.y + (band - h) / 2, w, h });
    }

    if (s.lines || s.verses) {
      const pt = deck ? Math.min(deck, fitted[i]) : fitted[i];
      const present = langs.filter((l) => (s.lines?.[l]?.length ?? 0) + (s.verses?.[l]?.length ?? 0) > 0);
      const runs: TextProps[] = [];
      present.forEach((l, li) => {
        if (li > 0) runs.push({ text: ' ', options: { breakLine: true, fontSize: Math.round(pt * 0.45) } });
        if (s.lines?.[l]) {
          let prev: string | null | undefined;
          for (const ln of s.lines[l]!) {
            if (s.speakers && ln.who && ln.who !== prev) runs.push(run(speakerLabel(ln.who, l) + ' ', l, { color: accent, bold: true, fontFace: UI_FONT, fontSize: Math.round(pt * 0.7) }));
            prev = ln.who;
            runs.push(run(ln.text, l, { breakLine: true, bold: ln.who === 'C' || ln.who === 'A', italic: !!s.refrain && scriptOf(l) === 'latin', ...sized(pt, l) }));
          }
        }
        if (s.verses?.[l]) {
          s.verses[l]!.forEach((x, xi) => {
            if (x.n) runs.push(run(`${x.n} `, l, { superscript: true, color: accent, fontFace: UI_FONT }));
            runs.push(run(x.text + ' ', l, { ...(xi === s.verses![l]!.length - 1 ? { breakLine: true } : {}), ...sized(pt, l) }));
          });
        }
      });
      sl.addText(runs, { ...bodyOf(s), fontSize: pt, color: hex(v.fg), align, valign: 'middle', lineSpacingMultiple: lh, paraSpaceAfter: 0 });
    } else if (s.blocks) {
      blocksOn(sl, s, s.blocks, langs, { W, padX, body, v, accent, blockImg, fontFor: font });
    } else {
      const pt = fitted[i];
      const runs: TextProps[] = [];
      for (const p of biParts(s.big, langs)) runs.push(run(v.uppercase_titles ? p.text.toUpperCase() : p.text, p.lang, { breakLine: true, color: hex(v.heading), bold: s.type !== 'item', ...sized(pt, p.lang) }));
      if (s.type === 'title') {
        for (const l of langs) runs.push(run(dateIn(r.date, l), l, { breakLine: true, fontSize: Math.round(pt * 0.4), color: hex(v.fg) }));
        runs.push({ text: `${r.start_time}${r.end_time ? `–${r.end_time}` : ''}`, options: { breakLine: true, fontSize: Math.round(pt * 0.4), color: hex(v.fg), fontFace: UI_FONT } });
      }
      if (s.sub) for (const p of biParts(s.sub, langs)) runs.push(run(p.text, p.lang, { breakLine: true, fontSize: Math.round(pt * 0.55 * k(p.lang)), color: accent }));
      for (const m of s.meta ?? []) runs.push({ text: m, options: { breakLine: true, fontSize: Math.round(pt * 0.4), color: hex(v.fg), fontFace: UI_FONT } });
      let y = body.y;
      let h = body.h;
      if (s.type === 'title' && logo?.data?.length) {
        const buf = Buffer.from(logo.data);
        const size = imageSize(buf);
        const lh2 = 1.1;
        const lw = size ? Math.min(3, (lh2 * size.w) / size.h) : lh2;
        sl.addImage({ data: dataUri(logo.mime, buf), x: align === 'left' ? padX : (W - lw) / 2, y: body.y, w: lw, h: lh2 });
        y += lh2 + 0.15;
        h -= lh2 + 0.15;
      }
      sl.addText(runs, { x: body.x, y, w: body.w, h, fontSize: pt, align, valign: 'middle', lineSpacingMultiple: 1.15 });
      // the bulletin link's QR code in the bottom-right corner, on a white card so it scans on dark templates
      const qr = s.corner ? blockImg.get(s.corner.id) : undefined;
      if (s.corner && qr) {
        // the corner and size the slide template chose
        const corner = v.qr_corner ?? 'bottom-right';
        const side = QR_SIZE_IN[v.qr_size ?? 'medium'];
        const cap = biText(s.corner.caption, langs, '\n');
        const capH = cap ? 0.32 * cap.split('\n').length : 0;
        const x = corner.endsWith('left') ? padX + 0.2 : W - padX - side - 0.2;
        const y0 = corner.startsWith('top') ? 1.0 : H - 0.75 - capH - side - 0.3;
        sl.addShape('rect', { x: x - 0.1, y: y0 - 0.1, w: side + 0.2, h: side + 0.2, fill: { color: 'FFFFFF' }, line: { color: 'FFFFFF' } });
        sl.addImage({ data: qr, x, y: y0, w: side, h: side });
        if (cap) sl.addText(cap, { x: x - 0.6, y: y0 + side + 0.15, w: side + 1.2, h: capH, fontFace: UI_FONT, fontSize: 12, color: hex(v.fg), align: 'center', valign: 'top' });
      }
    }

    // footer: church name · scripture reference · slide number
    const fy = H - 0.6;
    if (v.footer_church) sl.addText(biText(r.church.name, langs.slice(0, 1)), { x: padX, y: fy, w: body.w / 3, h: 0.4, fontFace: UI_FONT, fontSize: 11, color: hex(v.fg), transparency: 30, align: 'left' });
    if (v.footer_reference && s.footer) sl.addText(biText(s.footer, langs, '   '), { x: padX + body.w / 6, y: fy, w: (body.w * 2) / 3, h: 0.4, fontFace: UI_FONT, fontSize: 12, color: accent, align: 'center' });
    if (v.footer_number) sl.addText(String(i + 1), { x: W - padX - 1, y: fy, w: 1, h: 0.4, fontFace: UI_FONT, fontSize: 11, color: hex(v.fg), transparency: 30, align: 'right' });

    // the presenter's notes: what this slide belongs to
    const item = s.itemId != null ? r.items.find((x) => x.id === s.itemId) : null;
    if (item?.notes) sl.addNotes(item.notes);
  });

  return (await pptx.write({ outputType: 'nodebuffer', compression: true })) as Buffer;
}

/** QR codes and pictures side by side (on white cards so codes scan on dark templates), notes underneath. */
function blocksOn(
  sl: PptxGenJS.Slide,
  s: SlideDef,
  blocks: RenderedSlideBlock[],
  langs: Lang[],
  g: { W: number; padX: number; body: { x: number; y: number; w: number; h: number }; v: SlideThemeVars; accent: string; blockImg: Map<number, string>; fontFor: (v: SlideThemeVars, l: Lang) => string },
) {
  const { padX, body, v, accent, blockImg } = g;
  let y = body.y;
  if (s.big) {
    sl.addText(biText(s.big, langs, '  ·  '), { x: body.x, y, w: body.w, h: 0.8, fontSize: 32, bold: true, color: hex(v.heading), align: 'center', fontFace: g.fontFor(v, langs[0]) });
    y += 0.9;
  }
  const cards = blocks.filter((b) => b.kind !== 'text');
  const notes = blocks.filter((b) => b.kind === 'text');
  const notesH = notes.length ? 0.5 + 0.35 * notes.reduce((n, b) => n + linesOf(b.text, langs).length, 0) : 0;
  if (cards.length) {
    const gap = 0.4;
    const cw = Math.min(3.4, (body.w - gap * (cards.length - 1)) / cards.length);
    const ch = Math.min(cw + 1.0, body.y + body.h - y - notesH);
    const total = cards.length * cw + gap * (cards.length - 1);
    cards.forEach((b, i) => {
      const x = padX + (body.w - total) / 2 + i * (cw + gap);
      const cap = linesOf(b.caption, langs);
      const capH = Math.min(1.0, 0.3 * cap.length);
      const img = blockImg.get(b.id);
      const side = Math.min(cw - 0.3, ch - capH - 0.3);
      sl.addShape('rect', { x, y, w: cw, h: side + capH + 0.3, fill: { color: 'FFFFFF' }, line: { color: 'FFFFFF' } });
      if (img) sl.addImage({ data: img, x: x + (cw - side) / 2, y: y + 0.15, w: side, h: side });
      if (cap.length) sl.addText(cap.map((c) => ({ text: c.text, options: { breakLine: true, fontFace: g.fontFor(v, c.lang) } })), { x, y: y + 0.15 + side, w: cw, h: capH, fontSize: 12, color: '1E2430', align: 'center', valign: 'top' });
    });
    y += Math.min(cw + 1.0, ch) + 0.2;
  }
  for (const b of notes) {
    const ls = linesOf(b.text, langs);
    sl.addText(ls.map((c) => ({ text: c.text, options: { breakLine: true, fontFace: g.fontFor(v, c.lang) } })), { x: body.x, y, w: body.w, h: 0.35 * ls.length + 0.2, fontSize: 18, bold: b.bold !== false, color: accent, align: 'center' });
    y += 0.35 * ls.length + 0.3;
  }
}

/** Caption / note lines in the slide languages; a line that is the same in two languages is shown once. */
function linesOf(x: L10n | undefined, langs: Lang[]): { lang: Lang; text: string }[] {
  const seen = new Set<string>();
  const out: { lang: Lang; text: string }[] = [];
  for (const l of langs) {
    for (const raw of (x?.[l] ?? '').split(/\r?\n/)) {
      const t = raw.trim();
      if (t && !seen.has(t)) {
        seen.add(t);
        out.push({ lang: l, text: t });
      }
    }
  }
  return out;
}
