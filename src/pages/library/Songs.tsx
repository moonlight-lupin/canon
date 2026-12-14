// Library → Songs and hymnals.
import { useEffect, useMemo, useState } from 'react';
import { hasAnyText } from '../../../shared/labels.ts';
import { compareHymnNumbers } from '../../../shared/parts.ts';
import { api, useApi } from '../../api.ts';
import { useI18n } from '../../i18n.tsx';
import { Bi, Empty, Field, L10nInput, Loading, Modal, SearchBox, confirmAction, useAction, useSession } from '../../components/ui.tsx';
import { Icon } from '../../components/icons.tsx';
import { CsvTools } from '../../components/CsvTools.tsx';
import { InfoTip } from '../../components/InfoTip.tsx';
import { BulkSheetMusic } from './BulkSheetMusic.tsx';
import { JianpuView } from '../../components/Jianpu.tsx';
import { MAX_MELODY_CHARS } from '../../../shared/jianpu-prep.ts';
import { GuideLink } from '../template-ui.tsx';
import { qrPreviewUrl, scoreUrl } from '../../../shared/presentation.ts';
import type { Hymnal, Song, SongCategory, Stanza } from '../../types-client.ts';
import { type HymnalRow, LangBadges, langsIn, numbersOf, SONG_CAT_LABEL, SONG_CATS, songMatches } from './common.tsx';

export function Songs() {
  const { t, lt } = useI18n();
  const { canEdit } = useSession();
  const { data, reload } = useApi<Song[]>('/songs');
  const scoreCounts = useApi<Record<number, number>>('/songs/scores/counts');
  const melodyIds = useApi<number[]>('/songs/melodies/ids');
  const withMelody = useMemo(() => new Set(melodyIds.data ?? []), [melodyIds.data]);
  const { data: hymnals } = useApi<HymnalRow[]>('/hymnals');
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<SongCategory | ''>('');
  const [hymnal, setHymnal] = useState<string>('');
  const [edit, setEdit] = useState<Partial<Song> | null>(null);
  const [bulk, setBulk] = useState(false);
  const hid = Number(hymnal) || 0;
  const numIn = (s: Song) => s.hymnals?.find((h) => h.hymnal_id === hid)?.number;
  const rows = useMemo(() => {
    const xs = (data ?? []).filter((s) => (!cat || s.category === cat)
      && (!hymnal || (hymnal === 'none' ? !s.hymnals?.length : !!numIn(s)))
      && songMatches(s, q));
    return hid ? xs.sort((a, b) => compareHymnNumbers(numIn(a)!, numIn(b)!)) : xs;
  }, [data, cat, hymnal, q]);
  return (
    <>
      <div className="row" style={{ marginBottom: 12 }}>
        <div className="grow" style={{ maxWidth: 360 }}><SearchBox value={q} onChange={setQ} placeholder={t('Title, words or number (HP 123)')} /></div>
        <select value={cat} onChange={(e) => setCat(e.target.value as SongCategory | '')} style={{ width: 150 }} aria-label={t('Category')}>
          <option value="">{t('All')}</option>
          {SONG_CATS.map((c) => <option key={c} value={c}>{lt(SONG_CAT_LABEL[c])}</option>)}
        </select>
        {!!hymnals?.length && (
          <select value={hymnal} onChange={(e) => setHymnal(e.target.value)} style={{ width: 200 }} aria-label={t('Hymnal')}>
            <option value="">{t('All hymnals')}</option>
            {hymnals.map((h) => <option key={h.id} value={h.id}>{h.abbr} · {lt(h.name)}</option>)}
            <option value="none">{t('Not in a hymnal')}</option>
          </select>
        )}
        <div className="grow" />
        <CsvTools entity="songs" label={t('Hymns & songs')} onImported={reload} />
        {canEdit && <button className="btn" onClick={() => setBulk(true)}><Icon name="music" />{t('Upload sheet music')}</button>}
        {canEdit && <button className="btn primary" onClick={() => setEdit({ title: {}, stanzas: [{ label: '1', text: {} }], category: 'hymn', tags: [], public_domain: false, refrain_after_each: false, hymnals: [] })}><Icon name="plus" />{t('New song')}</button>}
      </div>
      {!data ? <Loading /> : (
        <div className="card flush table-wrap">
          <table className="t">
            <thead><tr><th style={{ width: 90 }}>{t('Number')}</th><th>{t('Title')}</th><th>{t('Author')}</th><th>{t('Tune')}</th><th>{t('Languages')}</th><th></th></tr></thead>
            <tbody>
              {rows.map((s) => {
                const present = langsIn(s.stanzas.map((x) => x.text));
                return (
                  <tr key={s.id} className="click" onClick={() => setEdit(s)}>
                    <td className="small nowrap" style={{ color: 'var(--reed-ink)', fontVariantNumeric: 'tabular-nums' }}>{hid ? `${hymnals?.find((h) => h.id === hid)?.abbr ?? ''} ${numIn(s) ?? ''}` : numbersOf(s)}</td>
                    <td>
                      <strong className="serif"><Bi v={s.title} /></strong>
                      {s.psalm ? <span className="badge reed" style={{ marginLeft: 6 }}>Ps {s.psalm}</span> : null}
                      {!s.stanzas.length && <span className="badge warn" style={{ marginLeft: 6 }}>{t('No words yet')}</span>}
                      {scoreCounts.data?.[s.id] ? <span className="badge" style={{ marginLeft: 6 }} title={t('Sheet music')}><Icon name="music" width={12} height={12} /> {scoreCounts.data[s.id]}</span> : null}
                      {withMelody.has(s.id) && <span className="badge" style={{ marginLeft: 6 }} title={t('Melody in numbered notation')}><Icon name="music" width={12} height={12} /> {t('Melody')}</span>}
                    </td>
                    <td className="small">{s.author}</td>
                    <td className="small muted">{s.tune}{s.meter ? ` · ${s.meter}` : ''}</td>
                    <td className="nowrap">
                      <LangBadges present={present} />
                    </td>
                    <td className="right">{s.public_domain ? <span className="badge ok">PD</span> : <span className="badge warn">© {s.ccli ? `CCLI ${s.ccli}` : ''}</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!rows.length && <Empty title="—" />}
        </div>
      )}
      {bulk && data && <BulkSheetMusic songs={data} hymnals={hymnals ?? []} onClose={() => setBulk(false)} onDone={() => scoreCounts.reload()} />}
      {edit && <SongEditor song={edit} hymnals={hymnals ?? []} canEdit={canEdit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); melodyIds.reload(); }} onScores={scoreCounts.reload} />}
    </>
  );
}

export function SongEditor({ song, hymnals, canEdit, onClose, onSaved, onScores }: { song: Partial<Song>; hymnals: Hymnal[]; canEdit: boolean; onClose: () => void; onSaved: () => void; onScores?: () => void }) {
  const { t, lt } = useI18n();
  const { run, busy } = useAction();
  const [s, setS] = useState<Partial<Song>>(song);
  const [refs, setRefs] = useState<{ hymnal_id: number; number: string }[]>((song.hymnals ?? []).map(({ hymnal_id, number }) => ({ hymnal_id, number })));
  const set = <K extends keyof Song>(k: K, v: Song[K]) => setS((x) => ({ ...x, [k]: v }));
  const stanzas = s.stanzas ?? [];
  const setStanza = (i: number, st: Stanza) => set('stanzas', stanzas.map((x, j) => (j === i ? st : x)));
  const move = (i: number, d: number) => {
    const a = [...stanzas];
    const [x] = a.splice(i, 1);
    a.splice(i + d, 0, x);
    set('stanzas', a);
  };
  const refsChanged = JSON.stringify(refs) !== JSON.stringify((song.hymnals ?? []).map(({ hymnal_id, number }) => ({ hymnal_id, number })));
  const refsOk = refs.every((r) => r.number.trim()) && new Set(refs.map((r) => r.hymnal_id)).size === refs.length;
  // the melody in numbered notation (0.21.0): kept apart from the song, saved with it
  const savedMelody = useApi<{ source: string | null }>(song.id ? `/songs/${song.id}/melody` : null);
  const [melody, setMelody] = useState<string | null>(song.id ? null : '');
  useEffect(() => { if (savedMelody.data && melody === null) setMelody(savedMelody.data.source ?? ''); }, [savedMelody.data]);
  const melodyChanged = melody !== null && melody.trim() !== (savedMelody.data?.source ?? '');
  const save = async () => {
    const { id, hymnals: _h, ...body } = s as Song;
    const saved = id
      ? await run(() => api.patch<Song>(`/songs/${id}`, body))
      : await run(() => api.post<Song>('/songs', body));
    if (!saved) return;
    // a new song now exists: if a later step fails (hymnal numbers, melody), Save again updates it — never a second copy
    if (!id) setS((x) => ({ ...x, id: saved.id }));
    if (refsChanged && !(await run(() => api.put(`/songs/${saved.id}/hymnals`, refs.map((r) => ({ ...r, number: r.number.trim() })))))) return;
    if (melodyChanged && !(await run(() => api.put(`/songs/${saved.id}/melody`, { source: melody })))) return;
    await run(async () => saved, t('Saved.'));
    onSaved();
  };
  const unused = hymnals.filter((h) => !refs.some((r) => r.hymnal_id === h.id));
  return (
    <Modal title={s.id ? lt(s.title) : t('New song')} onClose={onClose} size="lg" footer={canEdit ? (
      <>
        {s.id && <button className="btn danger left" onClick={async () => { if (await confirmAction(t('Are you sure?'), { danger: true, ok: t('Delete') }) && await run(() => api.del(`/songs/${s.id}`))) onSaved(); }}><Icon name="trash" />{t('Delete')}</button>}
        <button className="btn" onClick={onClose}>{t('Cancel')}</button>
        <button className="btn primary" disabled={busy || !hasAnyText(s.title) || !refsOk || (melody?.length ?? 0) > MAX_MELODY_CHARS} onClick={save}>{t('Save')}</button>
      </>
    ) : undefined}>
      <fieldset disabled={!canEdit} style={{ border: 0, padding: 0, margin: 0 }} className="stack">
        <Field label={t('Title')}><L10nInput value={s.title} onChange={(v) => set('title', v)} /></Field>
        <div className="form-grid">
          <Field label={t('Author')}><input value={s.author ?? ''} onChange={(e) => set('author', e.target.value)} /></Field>
          <Field label={t('Composer')}><input value={s.composer ?? ''} onChange={(e) => set('composer', e.target.value)} /></Field>
          <Field label={t('Tune')}><input value={s.tune ?? ''} onChange={(e) => set('tune', e.target.value)} /></Field>
          <Field label={t('Meter')}><input value={s.meter ?? ''} onChange={(e) => set('meter', e.target.value)} /></Field>
          <Field label={t('Year')}><input type="number" value={s.year ?? ''} onChange={(e) => set('year', e.target.value ? Number(e.target.value) : null)} /></Field>
          <Field label={t('Category')}>
            <select value={s.category} onChange={(e) => set('category', e.target.value as SongCategory)}>
              {SONG_CATS.map((c) => <option key={c} value={c}>{lt(SONG_CAT_LABEL[c])}</option>)}
            </select>
          </Field>
          {s.category === 'psalm' && <Field label="Psalm #"><input type="number" min={1} max={150} value={s.psalm ?? ''} onChange={(e) => set('psalm', e.target.value ? Number(e.target.value) : null)} /></Field>}
          <Field label={t('Tags')}><input value={(s.tags ?? []).join(', ')} onChange={(e) => set('tags', e.target.value.split(',').map((x) => x.trim()).filter(Boolean))} /></Field>
        </div>

        <div>
          <div className="row" style={{ marginBottom: 6 }}>
            <h3>{t('Hymnal numbers')}</h3>
            <div className="grow" />
            {canEdit && unused.length > 0 && (
              <button className="btn sm" onClick={() => setRefs([...refs, { hymnal_id: unused[0].id, number: '' }])}><Icon name="plus" />{t('Add number')}</button>
            )}
          </div>
          {!hymnals.length && <div className="field-hint">{t('Add your hymnals in Library → Hymnals to record hymn numbers.')}</div>}
          <div className="stack tight">
            {refs.map((r, i) => (
              <div key={i} className="row" style={{ flexWrap: 'nowrap' }}>
                <select value={r.hymnal_id} style={{ maxWidth: 280 }} aria-label={t('Hymnal')} onChange={(e) => setRefs(refs.map((x, j) => (j === i ? { ...x, hymnal_id: Number(e.target.value) } : x)))}>
                  {hymnals.filter((h) => h.id === r.hymnal_id || !refs.some((x) => x.hymnal_id === h.id)).map((h) => <option key={h.id} value={h.id}>{h.abbr} · {lt(h.name)}</option>)}
                </select>
                <input style={{ width: 110 }} value={r.number} placeholder="123" aria-label={t('Number')} maxLength={12} onChange={(e) => setRefs(refs.map((x, j) => (j === i ? { ...x, number: e.target.value } : x)))} />
                <button className="btn sm ghost icon danger" onClick={() => setRefs(refs.filter((_, j) => j !== i))} aria-label={t('Delete')}><Icon name="trash" /></button>
              </div>
            ))}
          </div>
        </div>

        <SheetMusicSection songId={s.id} canEdit={canEdit} onChanged={onScores} />
        {melody !== null && <MelodySection value={melody} onChange={setMelody} canEdit={canEdit} />}

        <div className="row">
          <label className="check"><input type="checkbox" checked={!!s.public_domain} onChange={(e) => set('public_domain', e.target.checked)} />{t('Public domain')}</label>
          <label className="check"><input type="checkbox" checked={!!s.refrain_after_each} onChange={(e) => set('refrain_after_each', e.target.checked)} />{t('Refrain after each stanza')}</label>
        </div>
        {!s.public_domain && (
          <div className="form-grid">
            <Field label={t('Copyright')}><input value={s.copyright ?? ''} onChange={(e) => set('copyright', e.target.value)} placeholder="© 2001 Thankyou Music" /></Field>
            <Field label={t('CCLI song #')}><input value={s.ccli ?? ''} onChange={(e) => set('ccli', e.target.value)} /></Field>
          </div>
        )}
        <h3>{t('Stanzas')}</h3>
        <div className="field-hint">{lt({ en: "Use label R for a refrain. Paste the Chinese words beside the English so bulletins and slides show both.", zh: '副歌标签请用 R。中英文并排输入，次序单与投影即可双语显示。' })}</div>
        {stanzas.map((st, i) => (
          <div key={i} className="card" style={{ padding: 12 }}>
            <div className="row" style={{ marginBottom: 6 }}>
              <Field label={t('Label')}><input style={{ width: 70 }} value={st.label} onChange={(e) => setStanza(i, { ...st, label: e.target.value })} /></Field>
              <div className="grow" />
              <button className="btn sm ghost icon" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Up"><Icon name="chevronDown" style={{ transform: 'rotate(180deg)' }} /></button>
              <button className="btn sm ghost icon" disabled={i === stanzas.length - 1} onClick={() => move(i, 1)} aria-label="Down"><Icon name="chevronDown" /></button>
              <button className="btn sm ghost icon danger" onClick={() => set('stanzas', stanzas.filter((_, j) => j !== i))} aria-label={t('Delete')}><Icon name="trash" /></button>
            </div>
            <L10nInput multiline serif rows={4} value={st.text} onChange={(v) => setStanza(i, { ...st, text: v })} />
          </div>
        ))}
        <div><button className="btn" onClick={() => set('stanzas', [...stanzas, { label: String(stanzas.filter((x) => /^\d+$/.test(x.label)).length + 1), text: {} }])}><Icon name="plus" />{t('Add stanza')}</button></div>
        <Field label={t('Notes')}><textarea rows={2} value={s.notes ?? ''} onChange={(e) => set('notes', e.target.value)} /></Field>
      </fieldset>
    </Modal>
  );
}

// ------------------------------------------------------------------ hymnals

export function Hymnals() {
  const { t } = useI18n();
  const { canEdit } = useSession();
  const { data: list, reload } = useApi<HymnalRow[]>('/hymnals');
  const [sel, setSel] = useState<number | null>(null);
  const [edit, setEdit] = useState<Partial<Hymnal> | null>(null);
  const current = list?.find((h) => h.id === sel) ?? list?.[0];
  return (
    <>
      <div className="row" style={{ marginBottom: 12 }}>
        <div className="small muted grow">{t('Printed hymnbooks your church sings from. A song can have a number in several hymnals.')}</div>
        {canEdit && <button className="btn primary" onClick={() => setEdit({ name: {}, abbr: '', sort: (list?.length ?? 0) + 1 })}><Icon name="plus" />{t('New hymnal')}</button>}
      </div>
      {!list ? <Loading /> : !list.length ? (
        <Empty title={t('No hymnals yet')}>{t('e.g. Hymns of Praise 赞美诗 (HP), Trinity Hymnal (TH)')}</Empty>
      ) : (
        <div className="grid" style={{ gridTemplateColumns: 'minmax(200px, 260px) minmax(0, 1fr)', alignItems: 'start' }}>
          <div className="stack tight">
            {list.map((h) => (
              <button key={h.id} className="card" onClick={() => setSel(h.id)} style={{ textAlign: 'left', cursor: 'pointer', font: 'inherit', color: 'inherit', padding: '10px 12px', borderColor: current?.id === h.id ? 'var(--reed)' : undefined }}>
                <div className="row between" style={{ flexWrap: 'nowrap' }}>
                  <strong className="serif"><Bi v={h.name} /></strong>
                  <span className="badge reed">{h.abbr}</span>
                </div>
                <div className="small muted">{[h.publisher, h.year].filter(Boolean).join(' · ')}{h.publisher || h.year ? ' · ' : ''}{h.song_count} {t('songs')}</div>
              </button>
            ))}
          </div>
          {current && <HymnalDetail key={current.id} hymnal={current} canEdit={canEdit} onEdit={() => setEdit(current)} onChanged={reload} />}
        </div>
      )}
      {edit && <HymnalEditor hymnal={edit} canEdit={canEdit} onClose={() => setEdit(null)} onSaved={(h) => { setEdit(null); if (h) setSel(h.id); reload(); }} />}
    </>
  );
}

export function HymnalDetail({ hymnal, canEdit, onEdit, onChanged }: { hymnal: HymnalRow; canEdit: boolean; onEdit: () => void; onChanged: () => void }) {
  const { t } = useI18n();
  const { data: songs, reload } = useApi<(Song & { number: string })[]>(`/hymnals/${hymnal.id}/songs`);
  const { data: hymnals } = useApi<HymnalRow[]>('/hymnals');
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<Song | null>(null);
  const ql = q.trim().toLowerCase();
  const rows = (songs ?? []).filter((s) => !ql || s.number.toLowerCase() === ql.replace(/^#/, '') || songMatches(s, q));
  const refresh = () => { reload(); onChanged(); };
  return (
    <div className="stack">
      <div className="row">
        <h3 className="serif" style={{ margin: 0 }}><Bi v={hymnal.name} /> <span className="badge reed">{hymnal.abbr}</span></h3>
        <div className="grow" />
        <CsvTools entity="hymnal_index" label={`${t('Hymnal index')} · ${hymnal.abbr}`} params={{ hymnal_id: hymnal.id }} onImported={refresh} />
        {canEdit && <button className="btn sm ghost" onClick={onEdit}><Icon name="edit" />{t('Edit')}</button>}
      </div>
      {hymnal.notes && <div className="small muted">{hymnal.notes}</div>}
      <div style={{ maxWidth: 320 }}><SearchBox value={q} onChange={setQ} placeholder={t('Number or title')} /></div>
      {!songs ? <Loading /> : (
        <div className="card flush table-wrap">
          <table className="t">
            <thead><tr><th style={{ width: 70 }}>{t('Number')}</th><th>{t('Title')}</th><th>{t('Author')}</th><th></th></tr></thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.id} className="click" onClick={() => setEdit(s)}>
                  <td className="nowrap" style={{ color: 'var(--reed-ink)', fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>{s.number}</td>
                  <td><strong className="serif"><Bi v={s.title} /></strong></td>
                  <td className="small">{s.author}</td>
                  <td className="right nowrap">
                    {!s.stanzas.length ? <span className="badge warn">{t('No words yet')}</span> : <LangBadges present={langsIn(s.stanzas.map((x) => x.text))} />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && <Empty title={songs.length ? '—' : t('No songs in this hymnal yet')}>{!songs.length && t('Add numbers in a song, or import the hymnal index from a CSV file.')}</Empty>}
        </div>
      )}
      {edit && <SongEditor song={edit} hymnals={hymnals ?? []} canEdit={canEdit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); refresh(); }} />}
    </div>
  );
}

export function HymnalEditor({ hymnal, canEdit, onClose, onSaved }: { hymnal: Partial<Hymnal>; canEdit: boolean; onClose: () => void; onSaved: (h?: Hymnal) => void }) {
  const { t, lt } = useI18n();
  const { run, busy } = useAction();
  const [h, setH] = useState(hymnal);
  const set = <K extends keyof Hymnal>(k: K, v: Hymnal[K]) => setH((x) => ({ ...x, [k]: v }));
  const save = async () => {
    const { id, ...rest } = h as Hymnal & { song_count?: number };
    const body = { name: rest.name, abbr: rest.abbr?.trim(), publisher: rest.publisher || null, year: rest.year ?? null, notes: rest.notes || null, sort: rest.sort ?? 0 };
    const r = id ? await run(() => api.patch<Hymnal>(`/hymnals/${id}`, body), t('Saved.')) : await run(() => api.post<Hymnal>('/hymnals', body), t('Saved.'));
    if (r) onSaved(r);
  };
  return (
    <Modal title={h.id ? lt(h.name) : t('New hymnal')} onClose={onClose} footer={canEdit ? (
      <>
        {h.id && <button className="btn danger left" onClick={async () => {
          if (await confirmAction(t('Delete this hymnal? Songs stay in the library; only their numbers in this hymnal are removed.'), { danger: true, ok: t('Delete') }) && await run(() => api.del(`/hymnals/${h.id}`))) onSaved();
        }}><Icon name="trash" />{t('Delete')}</button>}
        <button className="btn" onClick={onClose}>{t('Cancel')}</button>
        <button className="btn primary" disabled={busy || !hasAnyText(h.name) || !h.abbr?.trim()} onClick={save}>{t('Save')}</button>
      </>
    ) : undefined}>
      <fieldset disabled={!canEdit} style={{ border: 0, padding: 0, margin: 0 }} className="stack">
        <Field label={t('Name')}><L10nInput value={h.name} onChange={(v) => set('name', v)} placeholder={{ en: 'Hymns of Praise', zh: '赞美诗', 'zh-Hant': '讚美詩' }} /></Field>
        <div className="form-grid">
          <Field label={t('Abbreviation')} hint={t('Shown before numbers, e.g. HP 123')}><input value={h.abbr ?? ''} maxLength={12} onChange={(e) => set('abbr', e.target.value)} placeholder="HP" /></Field>
          <Field label={t('Publisher')}><input value={h.publisher ?? ''} onChange={(e) => set('publisher', e.target.value)} /></Field>
          <Field label={t('Year')}><input type="number" value={h.year ?? ''} onChange={(e) => set('year', e.target.value ? Number(e.target.value) : null)} /></Field>
          <Field label={t('Order')} hint={t('The first hymnal is the default for numbers')}><input type="number" value={h.sort ?? 0} onChange={(e) => set('sort', Number(e.target.value) || 0)} /></Field>
        </div>
        <Field label={t('Notes')}><textarea rows={2} value={h.notes ?? ''} onChange={(e) => set('notes', e.target.value)} /></Field>
      </fieldset>
    </Modal>
  );
}

// ------------------------------------------------------------------ texts

interface Score { id: number; name: string; mime: string; size: number }

/** A song's sheet music: scans or photos of the music (or a PDF), in page order. Added and removed at once. */
function SheetMusicSection({ songId, canEdit, onChanged }: { songId?: number; canEdit: boolean; onChanged?: () => void }) {
  const { t } = useI18n();
  const { run, busy } = useAction();
  const scores = useApi<Score[]>(songId ? `/songs/${songId}/scores` : null);
  const list = scores.data ?? [];
  const upload = async (files: FileList | null) => {
    if (!songId || !files?.length) return;
    for (const f of Array.from(files)) {
      const r = await run(() => api.upload<Score[]>(`/songs/${songId}/scores?name=${encodeURIComponent(f.name)}`, f));
      if (!r) break;
      scores.setData(r);
    }
    onChanged?.();
  };
  // a link (and QR code) to add pages from a phone: take photos of the hymnal there, no sign-in needed
  const [phone, setPhone] = useState<{ url: string; expires_at: string } | null>(null);
  const phoneLink = () => run(async () => setPhone(await api.post<{ url: string; expires_at: string }>(`/songs/${songId}/upload-link`, {})));
  const act = (p: Promise<Score[]>) => run(async () => {
    scores.setData(await p);
    onChanged?.();
  });
  return (
    <div>
      <div className="row" style={{ marginBottom: 6 }}>
        <h3>{t('Sheet music')}</h3>
        <InfoTip text={t('Scans or photos of the music (PNG, JPEG or WebP) or a PDF, up to 10 MB each, in page order. Musicians open them from the service planner (Outputs → Sheet music). They stay inside Canon: never on the share pages, the slides or for AI assistants.')} />
        <div className="grow" />
        {canEdit && songId && <button type="button" className="btn sm ghost" disabled={busy} onClick={() => void phoneLink()}><Icon name="qr" />{t('From a phone')}</button>}
        {canEdit && songId && (
          <label className={`btn sm${busy ? ' disabled' : ''}`}>
            <Icon name="upload" />{t('Add pages')}
            <input type="file" hidden multiple accept="image/png,image/jpeg,image/webp,application/pdf" disabled={busy} onChange={(e) => { void upload(e.target.files); e.target.value = ''; }} />
          </label>
        )}
      </div>
      {phone && (
        <div className="score-phone">
          <img src={qrPreviewUrl(phone.url)} alt={t('QR code of the upload link')} />
          <div className="stack tight small">
            <span>{t('Scan with a phone to take photos of the music (or choose files): each becomes the next page. No sign-in needed; the link works for 24 hours.')}</span>
            <span className="code" style={{ wordBreak: 'break-all' }}>{phone.url}</span>
            <button type="button" className="btn sm" onClick={() => { setPhone(null); scores.reload(); onChanged?.(); }}>{t('Done — show the new pages')}</button>
          </div>
        </div>
      )}
      {!songId ? <div className="field-hint">{t('Save the song first, then add its sheet music.')}</div>
        : !list.length ? <div className="field-hint">{t('No sheet music yet.')}</div>
        : (
          <div className="score-list">
            {list.map((f, i) => (
              <div key={f.id} className="score-item">
                <a href={scoreUrl(f.id)} target="_blank" rel="noreferrer" className="score-thumb" title={t('Open')}>
                  {f.mime === 'application/pdf' ? <span className="score-pdf">PDF</span> : <img src={scoreUrl(f.id)} alt={f.name} loading="lazy" />}
                </a>
                <div className="score-name small">{i + 1}. {f.name}</div>
                {canEdit && (
                  <div className="row tight">
                    <button type="button" className="btn sm ghost icon" disabled={busy || i === 0} onClick={() => act(api.post<Score[]>(`/songs/scores/${f.id}/move`, { by: -1 }))} aria-label={t('Move up')}><Icon name="chevronLeft" /></button>
                    <button type="button" className="btn sm ghost icon" disabled={busy || i === list.length - 1} onClick={() => act(api.post<Score[]>(`/songs/scores/${f.id}/move`, { by: 1 }))} aria-label={t('Move down')}><Icon name="chevronRight" /></button>
                    <button type="button" className="btn sm ghost icon danger" disabled={busy} onClick={async () => { if (await confirmAction(t('Remove this page of sheet music?'), { danger: true, ok: t('Remove') })) void act(api.del<Score[]>(`/songs/scores/${f.id}`)); }} aria-label={t('Delete')}><Icon name="trash" /></button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
    </div>
  );
}

/** An example to start from: a public-domain tune (OLD HUNDREDTH), with a line of words in English and in Chinese. */
const MELODY_EXAMPLE = `@1(G4)
@meter(4, 4)
N: {
  1 - 1 7, | 6, 5, 1 2 | 3 - - - | @br()
  3 3 3 2 | 1 4 3 - | 2 - - - ||
}
L: Praise {} God, from whom all bless- ings flow; {} {} {} praise him, all crea- tures here be- {} low;
L: 赞{}美真神万福之根，{}{}{}世上万民都当颂{}扬，
`;

/** A song's melody in numbered notation (jianpu), typed in jpFun's notation and drawn beside it as it is typed. */
function MelodySection({ value, onChange, canEdit }: { value: string; onChange: (v: string) => void; canEdit: boolean }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(!!value.trim());
  return (
    <div>
      <div className="row" style={{ marginBottom: 6 }}>
        <h3>{t('Melody in numbered notation')}</h3>
        <InfoTip text={t('The tune in numbered notation (jianpu), typed in the notation of jpFun, with a line of words under it for each stanza and language: L(1): for stanza 1, L(2): for stanza 2 …, or L: for every stanza. A rest (0) and a held beat (-) each take a word, like a note: write {} for one that has none. Canon draws it as you type; the slides show each stanza’s melody above its words and the bulletin prints it under the song’s title (both can be turned off in their templates). Saved with the song. Not on the share pages, and for AI assistants only when an administrator allows it (Settings → AI / MCP).')} />
        <div className="grow" />
        <GuideLink anchor="melodies" label={t('How to write it')} />
      </div>
      {!open ? (
        canEdit ? (
          <div className="row tight">
            <button type="button" className="btn sm" onClick={() => setOpen(true)}><Icon name="plus" />{t('Add a melody')}</button>
            <button type="button" className="btn sm ghost" onClick={() => { onChange(MELODY_EXAMPLE); setOpen(true); }}>{t('Start from an example')}</button>
          </div>
        ) : <div className="field-hint">{t('No melody yet.')}</div>
      ) : (
        <div className="melody-edit">
          <textarea rows={8} spellCheck={false} autoCapitalize="off" autoCorrect="off" autoComplete="off" value={value} readOnly={!canEdit} aria-label={t('Melody in numbered notation')}
            placeholder={'@1(G4)\n@meter(4, 4)\nN: 1 2 3 1 | 5 - 5 - |\nL: …'} onChange={(e) => onChange(e.target.value)} />
          <JianpuView source={value} delay={300} problems className="melody-preview" />
          {/* the length limit shows before Save refuses it: from 80% of the way */}
          {value.length > MAX_MELODY_CHARS * 0.8 && (
            <div className={`small melody-count${value.length > MAX_MELODY_CHARS ? ' over' : ' muted'}`}>
              {(value.length > MAX_MELODY_CHARS ? t('{n} of {max} characters: too long to save. Shorten it (comments starting with % count too).') : t('{n} of {max} characters'))
                .replace('{n}', value.length.toLocaleString()).replace('{max}', MAX_MELODY_CHARS.toLocaleString())}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
