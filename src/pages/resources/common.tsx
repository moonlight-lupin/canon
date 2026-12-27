// Shared by the lending library and the asset register (0.15): a names-only member search (a librarian or asset
// keeper needs no access to the member register), and QR label sheets (A4 sticker sheets or a label printer).
import { FitToScreen } from '../../components/onscreen.ts';
import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useSearchParams, Link } from 'react-router-dom';
import { api } from '../../api.ts';
import { useI18n } from '../../i18n.tsx';
import { ErrorBox, Field, Loading, useAction, useDebounced, useSession } from '../../components/ui.tsx';
import { Icon } from '../../components/icons.tsx';
import './resources.css';

export interface PersonHit { id: number; name: string; status: string; on_loan?: number; overdue?: number }

/** Type part of a name, pick the person. `endpoint` is the module's own names-only search. */
export function PersonSearch({ endpoint, value, onChange, placeholder, autoFocus }: {
  endpoint: '/lending/borrowers' | '/equipment/people';
  value: PersonHit | null;
  onChange: (p: PersonHit | null) => void;
  placeholder?: string;
  autoFocus?: boolean;
}) {
  const { t } = useI18n();
  const [q, setQ] = useState('');
  const dq = useDebounced(q, 200);
  const [hits, setHits] = useState<PersonHit[]>([]);
  useEffect(() => {
    if (!dq.trim()) return setHits([]);
    let live = true;
    api.get<PersonHit[]>(`${endpoint}?q=${encodeURIComponent(dq.trim())}`).then((r) => live && setHits(r)).catch(() => live && setHits([]));
    return () => {
      live = false;
    };
  }, [dq, endpoint]);
  if (value) {
    return (
      <div className="row" style={{ gap: 8, alignItems: 'center' }}>
        <strong>{value.name}</strong>
        {!!value.overdue && <span className="badge warn">{t('{n} overdue').replace('{n}', String(value.overdue))}</span>}
        <button type="button" className="btn sm ghost" onClick={() => onChange(null)}>{t('Change')}</button>
      </div>
    );
  }
  return (
    <div className="person-search">
      <input value={q} autoFocus={autoFocus} placeholder={placeholder ?? t('Type part of a name')} onChange={(e) => setQ(e.target.value)} aria-label={t('Member')} />
      {hits.length > 0 && (
        <ul className="person-hits" role="listbox">
          {hits.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => {
                onChange(p);
                setQ('');
              }}>
                {p.name}
                {!!p.on_loan && <span className="small muted"> · {t('{n} on loan').replace('{n}', String(p.on_loan))}</span>}
                {!!p.overdue && <span className="badge warn" style={{ marginLeft: 6 }}>{t('{n} overdue').replace('{n}', String(p.overdue))}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {dq.trim() && hits.length === 0 && <div className="small muted" style={{ marginTop: 4 }}>{t('No one on the member register by that name. Add them in Members first.')}</div>}
    </div>
  );
}

// ---------------------------------------------------------------- labels

export type LabelLayout = 'a4-3x8' | 'a4-3x7' | 'a4-5x13' | 'roll-62x29';
interface Sheet { cols: number; rows: number; w: number; h: number; top: number; left: number; gapX: number; gapY: number; page: [number, number] }
/** Sticker sheets and label-printer rolls, in millimetres. */
export const LABEL_LAYOUTS: Record<LabelLayout, { name: string; sheet: Sheet }> = {
  'a4-3x8': { name: 'A4 sheet, 24 labels (70 × 37 mm)', sheet: { cols: 3, rows: 8, w: 70, h: 37, top: 0.5, left: 0, gapX: 0, gapY: 0, page: [210, 297] } },
  'a4-3x7': { name: 'A4 sheet, 21 labels (63.5 × 38.1 mm, e.g. Avery L7160)', sheet: { cols: 3, rows: 7, w: 63.5, h: 38.1, top: 15.15, left: 7.2, gapX: 2.5, gapY: 0, page: [210, 297] } },
  'a4-5x13': { name: 'A4 sheet, 65 small labels (38.1 × 21.2 mm, e.g. Avery L7651)', sheet: { cols: 5, rows: 13, w: 38.1, h: 21.2, top: 10.7, left: 4.7, gapX: 2.5, gapY: 0, page: [210, 297] } },
  'roll-62x29': { name: 'Label printer, 62 × 29 mm (one label per page)', sheet: { cols: 1, rows: 1, w: 62, h: 29, top: 0, left: 0, gapX: 0, gapY: 0, page: [62, 29] } },
};

export interface LabelData { id: number; number: string; qr: string; line1: string; line2?: string | null }

type LabelKind = 'lending' | 'equipment';
type RawLabel = Record<string, unknown> & { id: number; number: string; qr: string };
/** What to print: copies or assets by id, or every copy of some books (`fresh`: only those without a printed label). */
interface LabelPick { ids?: number[]; books?: number[]; fresh?: boolean }
/** Asked for in lots, so a whole catalogue prints and no address gets too long. */
const LOT = 200;
const lots = (ids: number[]) => Array.from({ length: Math.ceil(ids.length / LOT) }, (_, i) => ids.slice(i * LOT, (i + 1) * LOT));

/** Ticked rows of a list, kept while the search and filters change. */
export function usePicks() {
  const [picks, setPicks] = useState<ReadonlySet<number>>(new Set());
  return {
    picks,
    toggle: (id: number) => setPicks((o) => {
      const n = new Set(o);
      if (!n.delete(id)) n.add(id);
      return n;
    }),
    clear: () => setPicks(new Set()),
  };
}

/** Print labels for the ticked rows, or for the whole list as filtered when none is ticked. */
export function PrintLabels({ kind, listed, picks, clear, fresh }: { kind: LabelKind; listed: number[]; picks: ReadonlySet<number>; clear: () => void; fresh: boolean }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const ids = picks.size ? [...picks] : listed;
  if (!ids.length) return null;
  const pick: LabelPick = kind === 'lending' ? { books: ids, fresh } : { ids };
  return (
    <>
      {picks.size > 0 && <button className="btn sm ghost" onClick={clear}>{t('Clear ticks')}</button>}
      <button className="btn" title={picks.size ? undefined : t('Labels for everything in the list below. Tick some to print only those.')} onClick={() => navigate(`/${kind}/labels`, { state: pick })}>
        <Icon name="qr" />{picks.size ? t('Print labels ({n} ticked)').replace('{n}', String(picks.size)) : t('Print labels')}
      </button>
    </>
  );
}

function useLabels(kind: LabelKind, pick: LabelPick) {
  const [data, setData] = useState<{ base: string; labels: RawLabel[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const key = JSON.stringify(pick);
  useEffect(() => {
    let live = true;
    const p = JSON.parse(key) as LabelPick;
    const param = p.books ? 'books' : kind === 'lending' ? 'copies' : 'items';
    setData(null);
    setError(null);
    (async () => {
      const labels: RawLabel[] = [];
      let base = '';
      for (const lot of lots(p.books ?? p.ids ?? [])) {
        const r = await api.get<{ base: string; labels: RawLabel[] }>(`/${kind}/labels?${param}=${lot.join(',')}${p.fresh ? '&fresh=1' : ''}&base=${encodeURIComponent(location.origin)}`);
        if (!live) return;
        base = r.base;
        labels.push(...r.labels);
      }
      labels.sort((a, b) => a.number.localeCompare(b.number, 'en', { numeric: true }));
      setData({ base, labels });
    })().catch((e) => live && setError((e as Error).message));
    return () => {
      live = false;
    };
  }, [kind, key]);
  return { data, error };
}

/** The print page for labels: choose the layout and where to start on a part-used sheet, then Print. */
export function LabelsPage({ kind }: { kind: LabelKind }) {
  const { t, lt } = useI18n();
  const { settings, can } = useSession();
  const { run, busy } = useAction();
  const [sp] = useSearchParams();
  // a few by their numbers in the address (one book, one item); a list from the page before, kept over a reload
  const listed = useLocation().state as LabelPick | null;
  const param = kind === 'lending' ? 'copies' : 'items';
  const inAddress = (sp.get(param) ?? '').split(',').map(Number).filter((n) => Number.isInteger(n) && n > 0);
  const raw = useLabels(kind, inAddress.length ? { ids: inAddress } : listed ?? {});
  const [marked, setMarked] = useState(false);
  const [layout, setLayout] = useState<LabelLayout>(() => {
    try {
      return (localStorage.getItem('canon.labels.layout') as LabelLayout) || 'a4-3x8';
    } catch {
      return 'a4-3x8';
    }
  });
  const [start, setStart] = useState(1);
  // lines to cut along, for plain paper; off for sheets that are cut already, where a line shows if the paper shifts
  const [borders, setBorders] = useState(() => {
    try {
      return localStorage.getItem('canon.labels.borders') !== 'off';
    } catch {
      return true;
    }
  });
  const chooseBorders = (on: boolean) => {
    setBorders(on);
    try {
      localStorage.setItem('canon.labels.borders', on ? 'on' : 'off');
    } catch { /* not remembered */ }
  };
  const choose = (l: LabelLayout) => {
    setLayout(l);
    setStart(1);
    try {
      localStorage.setItem('canon.labels.layout', l);
    } catch { /* not remembered */ }
  };
  const labels: LabelData[] = useMemo(() => (raw.data?.labels ?? []).map((r) => kind === 'lending'
    ? { id: r.id, number: r.number, qr: r.qr, line1: String(r.title ?? ''), line2: (r.shelf as string | null) ?? null }
    : { id: r.id, number: r.number, qr: r.qr, line1: String(r.name ?? ''), line2: (r.location as string | null) ?? null }), [raw.data, kind]);
  const s = LABEL_LAYOUTS[layout].sheet;
  const perPage = s.cols * s.rows;
  const cells: (LabelData | null)[] = [...Array.from({ length: Math.min(start - 1, perPage - 1) }, () => null), ...labels];
  const pages: (LabelData | null)[][] = [];
  for (let i = 0; i < cells.length; i += perPage) pages.push(cells.slice(i, i + perPage));
  const church = lt(settings?.church_name ?? {});
  const back = kind === 'lending' ? '/lending?tab=catalogue' : '/equipment';
  if (raw.error) return <ErrorBox error={raw.error} />;
  if (!raw.data) return <Loading />;
  const mark = async () => {
    const done = await run(async () => {
      for (const lot of lots(labels.map((l) => l.id))) await api.post(`/${kind}/labels/printed`, { ids: lot });
      return true;
    }, t('Marked as printed.'));
    if (done) setMarked(true);
  };
  const small = layout === 'a4-5x13';
  return (
    <div className="labels-screen">
      <style>{`@media print { @page { size: ${s.page[0]}mm ${s.page[1]}mm; margin: 0; } }`}</style>
      <div className="labels-bar no-print">
        <Link className="btn sm ghost" to={back}><Icon name="chevronLeft" />{t('Back')}</Link>
        <Field label={t('Labels')}>
          <select value={layout} onChange={(e) => choose(e.target.value as LabelLayout)}>
            {(Object.keys(LABEL_LAYOUTS) as LabelLayout[]).map((k) => <option key={k} value={k}>{t(LABEL_LAYOUTS[k].name)}</option>)}
          </select>
        </Field>
        {perPage > 1 && (
          <Field label={t('Start at label')} hint={t('On a part-used sheet')}>
            <input type="number" min={1} max={perPage} value={start} style={{ width: 80 }} onChange={(e) => setStart(Math.max(1, Math.min(perPage, Number(e.target.value) || 1)))} />
          </Field>
        )}
        {perPage > 1 && (
          <label className="labels-borders" title={t('Lines to cut along, on plain paper. Untick for sticker sheets that are cut already.')}>
            <input type="checkbox" checked={borders} onChange={(e) => chooseBorders(e.target.checked)} />{t('Borders for cutting')}
          </label>
        )}
        <div className="grow" />
        <span className="small muted">{t('Labels: {n}').replace('{n}', String(labels.length))}</span>
        <button className="btn sm primary" disabled={!labels.length} onClick={() => window.print()}><Icon name="print" />{t('Print')}</button>
      </div>
      <p className="small muted no-print labels-tip">{t('Print at 100% (not “fit to page”). The QR code opens the item in Canon at {address}, on a phone on the church network.').replace('{address}', raw.data?.base ?? '')}</p>
      {!labels.length && <p className="no-print labels-tip">{t('No labels to print. Go back and choose from the list.')}</p>}
      {!!labels.length && can(kind, 'edit') && !marked && (
        <div className="callout row no-print labels-tip">
          <span className="grow small">{t('When the labels have come out well, mark them as printed. They then leave the “Label not printed” list.')}</span>
          <button className="btn sm" disabled={busy} onClick={mark}><Icon name="check" />{t('Mark as printed')}</button>
        </div>
      )}
      <FitToScreen deps={[pages.length, s.page[0]]}>
      {pages.map((page, pi) => (
        <div key={pi} className="label-page" style={{ width: `${s.page[0]}mm`, height: `${s.page[1]}mm`, paddingTop: `${s.top}mm`, paddingLeft: `${s.left}mm` }}>
          <div className="label-grid" style={{ gridTemplateColumns: `repeat(${s.cols}, ${s.w}mm)`, gridAutoRows: `${s.h}mm`, columnGap: `${s.gapX}mm`, rowGap: `${s.gapY}mm` }}>
            {page.map((l, i) => (
              <div key={i} className={`label${small ? ' small' : ''}${borders && perPage > 1 && l ? ' cut' : ''}`}>
                {l && (
                  <>
                    {/* the QR code is drawn by Canon's own server */}
                    <div className="label-qr" dangerouslySetInnerHTML={{ __html: l.qr }} />
                    <div className="label-text">
                      <div className="label-number">{l.number}</div>
                      {!small && <div className="label-line1">{l.line1}</div>}
                      {!small && l.line2 && <div className="label-line2">{l.line2}</div>}
                      {!small && <div className="label-church">{church}</div>}
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      ))}
      </FitToScreen>
    </div>
  );
}
