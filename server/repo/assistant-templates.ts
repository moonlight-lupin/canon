// Slide and bulletin templates made by an AI assistant (0.24.0, canon_save_template). An assistant only ever makes new
// templates and changes the ones it made: Canon's own, the church's, the church default and any that a coming service
// or an order of worship uses are refused, so a mistake can't reach this Sunday's slides or bulletin. Which templates
// assistants made is kept in settings meta; a deleted one leaves the list, since SQLite may give its id again.
import type { L10n } from '../../shared/types.ts';
import { COVER_STYLES, PAPER_SIZES, SECTION_KEY_RE, SECTION_TYPES, type BulletinOptions, type BulletinSection } from '../../shared/presentation.ts';
import { FONT_PRESETS, FONT_SCRIPTS, QR_CORNERS, QR_SIZE_PX, type SlideThemeVars } from '../../shared/slide-theme.ts';
import { get, tx } from '../db.ts';
import { churchToday } from '../lib/dates.ts';
import { BadRequest } from '../lib/table.ts';
import * as P from './presentation.ts';

export type LookKind = 'slide' | 'bulletin';
type Json = Record<string, unknown>;

/** Bulletin settings that follow from page_layout, and the slide picture that only an upload sets: not offered. */
const DERIVED = ['full_text_section', 'announcements_section', 'announcements_heading', 'back_page', 'sections'] as const;

/** What each setting takes, sent with a template's settings: an assistant needs no other document to change them. */
const CHOICES: Record<LookKind, Json> = {
  slide: {
    base: ['dark', 'light'], 'bg, fg, accent, heading': '#rrggbb (background, words, small headings and verse numbers, big titles)',
    bg_fit: ['cover', 'contain', 'tile'], bg_dim: '0–0.9: the background colour over the picture',
    ...Object.fromEntries(FONT_SCRIPTS.map((s) => [`font_${s}`, FONT_PRESETS[s].map((f) => ({ name: f.label.en, value: f.stack }))])),
    scale: '0.6–1.5 (largest text size)', line_height: '1–2', align: ['center', 'left'], aspect: ['16:9', '4:3'],
    max_lines_multi: '1–6 lines per language, with two or more languages', max_lines_single: '1–8 lines, with one language',
    qr_corner: QR_CORNERS, qr_size: Object.keys(QR_SIZE_PX), langs: 'language codes; [] = the church’s', lang_scale: '{"zh": 1.15}: 0.6–1.6 in steps of 0.05',
    closing_text: '{"<lang>": "text"}', 'the others': 'true / false',
  },
  bulletin: {
    paper: PAPER_SIZES, layout: ['parallel', 'stacked'], font_pt: '7–16 in steps of 0.5; null = the paper’s own', cover: ['default', 'banner', ...COVER_STYLES],
    banner: '{"bg": "#rrggbb", "fg": "#rrggbb"}', languages: ['service', 'primary'],
    print: { song: ['full', 'first_stanza', 'title'], scripture: ['full', 'reference'], text: ['full', 'title'], other: ['full', 'title'] },
    order_style: ['list', 'table'], hymn_number: ['abbr', 'number', 'none'],
    page_layout: `the whole list of sections in printed order: {"type", "new_page", "keep_together", "last_page" (back cover), "heading", "text", "key" (weekly_text), "roles", "blocks" (ids)}. Types: ${SECTION_TYPES.join(', ')}`,
    'the others': 'true / false',
  },
};

const refuse = (what: string): never => {
  throw new BadRequest(`${what} An assistant can't change it: make a copy instead (copy_from, with a name) and change the copy.`);
};

/** Why an assistant may not change this template (it throws), or nothing. */
function assertAssistants(kind: LookKind, id: number) {
  const slide = kind === 'slide';
  const cur = slide ? P.getTheme(id) : P.getTemplate(id);
  if (cur.builtin) refuse('This is one of Canon’s own templates.');
  if ((slide ? P.resolveSlideThemeId(null) : P.resolveBulletinTemplate(null).template_id) === id) refuse('This is the church’s default template.');
  if (!P.assistantMade(kind).includes(id)) refuse('This template was made by someone at the church.');
  const col = slide ? 'slide_theme_id' : 'bulletin_template_id';
  const service = get<{ date: string }>(`SELECT date FROM services WHERE ${col} = ? AND date >= ? ORDER BY date LIMIT 1`, id, churchToday());
  if (service) refuse(`The service on ${service.date} uses this template.`);
  if (get(`SELECT 1 FROM templates WHERE ${col} = ? AND hidden = 0`, id)) refuse('A service template uses this template, so new services start with it.');
}

/** A template with every setting an assistant can change, and what each one takes. */
export function lookDetail(kind: LookKind, id: number) {
  const slide = kind === 'slide';
  const t = slide ? P.getTheme(id) : P.getTemplate(id);
  let editable = true;
  let why: string | undefined;
  try {
    assertAssistants(kind, id);
  } catch (e) {
    editable = false;
    why = (e as Error).message;
  }
  const common = { id: t.id, ref: t.ref ?? undefined, name: t.name, archived: t.hidden || undefined, built_in: !!t.builtin || undefined, can_change: editable, ...(why ? { why } : {}) };
  if (slide) {
    const { bg_image, ...vars } = P.getTheme(id).vars;
    const th = P.getTheme(id);
    return { ...common, background_picture: !!bg_image, own_css: !!th.css?.trim() || undefined, settings: { base: th.base, ...vars } as Json, choices: CHOICES.slide };
  }
  const b = P.getTemplate(id);
  const settings = Object.fromEntries(Object.entries(b.options).filter(([k]) => !(DERIVED as readonly string[]).includes(k)));
  return {
    ...common, description: b.description, settings: settings as Json, choices: CHOICES.bulletin,
    blocks: P.listBlocks().map((x) => ({ id: x.id, kind: x.kind, name: x.name })),
  };
}

// ---------------------------------------------------------------- checking what was sent

const isObj = (v: unknown): v is Json => !!v && typeof v === 'object' && !Array.isArray(v);
/** What was sent, as it was kept: numbers within a rounding step, colours in any case, texts trimmed. */
function same(sent: unknown, kept: unknown): boolean {
  if (typeof sent === 'number' && typeof kept === 'number') return Math.abs(sent - kept) <= (Math.abs(kept) > 6 ? 0.26 : 0.026);
  if (typeof sent === 'string' && typeof kept === 'string') return sent.trim().toLowerCase() === kept.trim().toLowerCase();
  if (Array.isArray(sent)) return Array.isArray(kept) && sent.length === kept.length && sent.every((x, i) => same(x, kept[i]));
  if (isObj(sent)) return isObj(kept) && Object.entries(sent).every(([k, v]) => same(v, kept[k]) || (kept[k] === undefined && (v === '' || v === 1 || v === false || v === null)));
  return sent === kept || (sent === null && kept === undefined);
}
const short = (v: unknown) => (JSON.stringify(v) ?? 'nothing').slice(0, 80);

/** Canon's own check keeps what it can use and drops the rest without a word; an assistant is told instead. */
function problems(sent: Json, kept: Json, path = ''): string[] {
  const out: string[] = [];
  for (const [k, v] of Object.entries(sent)) {
    const name = path + k;
    if (!Object.hasOwn(kept, k)) out.push(`"${name}" is not a setting.`);
    else if (k === 'page_layout') out.push(...layoutProblems(v, kept[k] as BulletinSection[]));
    else if ((k === 'print' || k === 'banner') && isObj(v)) out.push(...problems(v, kept[k] as Json, `${name}.`));
    else if (!same(v, kept[k])) out.push(`"${name}" can't be ${short(v)}.`);
  }
  return out;
}
function layoutProblems(v: unknown, kept: BulletinSection[]): string[] {
  if (!Array.isArray(v) || !v.length) return ['"page_layout" is the whole list of sections, in printed order.'];
  const out: string[] = [];
  const blocks = new Set(P.listBlocks().map((b) => b.id));
  // the back cover is moved to the end: compare in that order
  const list = [...v.filter((s) => !isObj(s) || !s.last_page), ...v.filter((s) => isObj(s) && s.last_page)];
  for (const s of list) {
    if (!isObj(s) || !SECTION_TYPES.includes(s.type as never)) out.push(`"page_layout": ${short(isObj(s) ? s.type : s)} is not a section type.`);
    else if (Array.isArray(s.blocks)) for (const b of s.blocks) if (!blocks.has(b as number)) out.push(`"page_layout": there is no QR code, picture or note ${short(b)}.`);
    if (isObj(s) && s.key !== undefined && !(typeof s.key === 'string' && SECTION_KEY_RE.test(s.key))) out.push(`"page_layout": the key ${short(s.key)} may hold small letters, numbers, - and _ only.`);
  }
  if (!list.some((s) => isObj(s) && s.type === 'order')) out.push('"page_layout" needs the "order" section: the order of service itself.');
  if (out.length) return out;
  if (list.length !== kept.length) return ['"page_layout": a section that prints once is there twice, or there are more than 40.'];
  list.forEach((s: Json, i) => {
    const { id: _id, ...rest } = s;
    for (const [k, x] of Object.entries(rest)) if (!same({ [k]: x }, kept[i])) out.push(`"page_layout": section ${i + 1} (${String(s.type)}) can't take ${k} ${short(x)}.`);
  });
  return out;
}

// ---------------------------------------------------------------- saving

export interface LookInput {
  id?: number;
  copy_from?: number;
  name?: L10n;
  description?: L10n;
  settings?: Json;
}

/** Make a template (a copy of another, or of the church's default) or change one an assistant made. All or nothing. */
export function saveLook(kind: LookKind, input: LookInput) {
  const slide = kind === 'slide';
  if (input.id && input.copy_from) throw new BadRequest('Give id (to change a template) or copy_from (to make one), not both.');
  if (!input.id && !Object.values(input.name ?? {}).some((x) => x?.trim())) throw new BadRequest('A new template needs a name of its own.');
  if (slide && input.description !== undefined) throw new BadRequest('Slide templates have no description.');
  if (input.id && !input.name && !input.description && !input.settings) throw new BadRequest('Nothing to change: give name, description or settings.');
  return tx(() => {
    let id = input.id;
    if (id) assertAssistants(kind, id);
    else {
      const from = input.copy_from ?? (slide ? P.resolveSlideThemeId(null) : P.resolveBulletinTemplate(null).template_id);
      if (!from) throw new BadRequest('There is no template to start from: give copy_from.');
      id = (slide ? P.duplicateTheme(from) : P.duplicateTemplate(from)).id;
      P.setAssistantMade(kind, [...P.assistantMade(kind), id]);
    }
    const sent = input.settings ?? {};
    // (a new bulletin template doesn't keep the description of the one it was copied from: it may no longer fit)
    if (slide) {
      const { base, ...vars } = sent;
      if (base !== undefined && base !== 'dark' && base !== 'light') throw new BadRequest('"base" is "dark" or "light".');
      P.updateTheme(id, { name: input.name, base: base as 'dark' | 'light' | undefined, vars: vars as Partial<SlideThemeVars> });
    } else P.updateTemplate(id, { name: input.name, description: input.description ?? (input.id ? undefined : {}), options: sent as Partial<BulletinOptions> });
    const now = lookDetail(kind, id);
    // thrown inside the transaction: a setting that can't be used leaves nothing behind
    const bad = problems(sent, now.settings);
    if (bad.length) throw new BadRequest(`Nothing was saved. ${bad.join(' ')} See "choices" in canon_get_templates {"kind":"${kind}","id":${input.id ?? input.copy_from ?? '…'}}.`);
    return now;
  });
}

/** Where a person looks at a template: its editor, with the preview on a sample service. */
export const previewPath = (kind: LookKind, id: number) => `/${kind}-templates?edit=${id}`;
