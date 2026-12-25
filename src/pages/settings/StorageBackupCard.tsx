// Settings → Backups → Backup storage (0.23.0): S3-type storage — AWS S3, Cloudflare R2, Backblaze B2, DigitalOcean
// Spaces, or the church's own server. Every backup is also sent there; a restore can be tested without touching the data.
import { useState } from 'react';
import { api, useApi } from '../../api.ts';
import { useI18n } from '../../i18n.tsx';
import { dateLocale } from '../../../shared/languages.ts';
import { Field, confirmAction, useAction } from '../../components/ui.tsx';
import { Icon } from '../../components/icons.tsx';
import { GuideLink } from '../template-ui.tsx';

interface S3Status {
  connected: boolean;
  endpoint: string;
  region: string;
  bucket: string;
  folder: string;
  access_key_id: string;
  connected_at: string | null;
  last: { at: string; ok: boolean; file?: string; error?: string } | null;
  tested: { at: string; ok: boolean; file?: string; error?: string } | null;
}
interface S3File { name: string; size: number; created: string }
interface Tested { file: string; made_at: string; members: number; services: number; archives: number }

const EMPTY = { endpoint: '', region: '', bucket: '', folder: 'canon', access_key_id: '', secret_access_key: '' };
const mb = (n: number) => `${(n / 1e6).toFixed(1)} MB`;

export function StorageBackupCard({ dbEncrypted, onCopied }: { dbEncrypted: boolean; onCopied: () => void }) {
  const { t, lang } = useI18n();
  const { run, busy } = useAction();
  const st = useApi<S3Status>('/backups/s3');
  const [form, setForm] = useState<typeof EMPTY | null>(null);
  const [files, setFiles] = useState<S3File[] | null>(null);
  const [tested, setTested] = useState<Tested | null>(null);
  const [doing, setDoing] = useState<'send' | 'test' | 'copy' | null>(null);
  const s = st.data;
  if (!s) return null;

  const when = (iso: string) => new Date(iso).toLocaleString(dateLocale(lang), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const set = (k: keyof typeof EMPTY) => (e: { target: { value: string } }) => setForm({ ...form!, [k]: e.target.value });
  const load = async () => setFiles((await api.get<{ files: S3File[] }>('/backups/s3/files')).files);
  /** Something that takes a while: the button says what is going on, and the card shows how it went, also when it failed. */
  const long = (what: NonNullable<typeof doing>, fn: () => Promise<unknown>, done?: string) => run(async () => {
    setDoing(what);
    try {
      await fn();
    } finally {
      setDoing(null);
      await st.reload();
    }
  }, done);

  const connect = () => run(async () => {
    st.setData(await api.post<S3Status>('/backups/s3/connect', form!));
    setForm(null);
    setFiles(null);
    setTested(null);
  }, t('Connected: the storage answered. Now send a backup.'));
  const send = () => long('send', async () => {
    await api.post('/backups/s3/upload', {});
    if (files) await load();
  }, t('Sent to the backup storage.'));
  const test = () => long('test', async () => {
    setTested(null);
    setTested((await api.post<{ result: Tested }>('/backups/s3/test', {})).result);
  });
  const copy = (f: S3File) => long('copy', async () => {
    await api.post(`/backups/s3/files/${encodeURIComponent(f.name)}/copy`, {});
    onCopied();
  }, t('Copied to this computer: it is in Saved backups, to restore from there.'));
  const disconnect = async () => {
    if (!await confirmAction(t('Stop using this storage? Canon forgets its key and sends no more backups there; the backups already in it stay.'))) return;
    run(async () => {
      st.setData(await api.post<S3Status>('/backups/s3/disconnect', {}));
      setFiles(null);
      setTested(null);
    }, t('Backup storage disconnected.'));
  };

  return (
    <section className="card stack">
      <div className="row between">
        <h3 style={{ margin: 0 }}>{t('Backup storage (S3)')}</h3>
        <div className="row">
          {s.connected ? <span className="badge ok"><Icon name="check" />{t('Connected')}</span> : <span className="badge">{t('Not connected')}</span>}
          <GuideLink anchor="backup-storage" />
        </div>
      </div>
      <p className="small muted" style={{ margin: 0 }}>
        {t('Also send every backup to a bucket: Amazon S3, Cloudflare R2, Backblaze B2, DigitalOcean Spaces, or the church’s own S3 server. Use it beside Google Drive, or instead of it. Canon only adds backups there and never deletes any: the storage’s own rule removes old ones.')}
      </p>
      {!dbEncrypted && <div className="callout warn small">{t('Encrypt this Canon first (Settings → Security & privacy): only the backups of an encrypted Canon are sent here.')}</div>}

      {!s.connected && !form && (
        <div className="row"><button className="btn primary" onClick={() => setForm(EMPTY)}><Icon name="link" />{t('Connect a storage')}</button></div>
      )}

      {form && (
        <form className="stack" onSubmit={(e) => { e.preventDefault(); connect(); }}>
          <div className="form-grid">
            <Field label={t('Storage address')} hint={t('From the storage’s page, without the bucket. For Amazon, leave it empty and enter the region.')}>
              <input value={form.endpoint} onChange={set('endpoint')} spellCheck={false} autoComplete="off" placeholder="https://…" />
            </Field>
            <Field label={t('Region')} hint={t('For example eu-west-1. Leave it empty when the storage doesn’t name one.')}>
              <input value={form.region} onChange={set('region')} spellCheck={false} autoComplete="off" />
            </Field>
            <Field label={t('Bucket')} hint={t('Make it at the storage first; keep it private.')}>
              <input value={form.bucket} onChange={set('bucket')} spellCheck={false} autoComplete="off" placeholder="church-backups" />
            </Field>
            <Field label={t('Folder in the bucket')}>
              <input value={form.folder} onChange={set('folder')} spellCheck={false} autoComplete="off" />
            </Field>
            <Field label={t('Access key ID')}>
              <input value={form.access_key_id} onChange={set('access_key_id')} spellCheck={false} autoComplete="off" />
            </Field>
            <Field label={t('Secret access key')} hint={s.connected ? t('Leave empty to keep the one there is.') : undefined}>
              <input type="password" value={form.secret_access_key} onChange={set('secret_access_key')} spellCheck={false} autoComplete="new-password" />
            </Field>
          </div>
          <div className="small muted">{t('Use a key for this bucket only that may list, read and write. It doesn’t need to delete, and is safer without.')}</div>
          <div className="row end">
            <button type="button" className="btn" onClick={() => setForm(null)} disabled={busy}>{t('Cancel')}</button>
            <button type="submit" className="btn primary" disabled={busy || !form.bucket.trim() || !form.access_key_id.trim() || (!s.connected && !form.secret_access_key.trim())}>{t('Connect')}</button>
          </div>
        </form>
      )}

      {s.connected && !form && (
        <>
          <div className="small">
            {t('Connected to')} <strong>{s.bucket}{s.folder ? `/${s.folder}` : ''}</strong> · <span className="code">{s.endpoint.replace(/^https:\/\//, '')}</span> · {s.region}{' '}
            <button type="button" className="btn sm ghost" onClick={() => setForm({ endpoint: s.endpoint, region: s.region, bucket: s.bucket, folder: s.folder, access_key_id: s.access_key_id, secret_access_key: '' })} disabled={busy}>{t('Edit')}</button>
          </div>
          {s.last && (
            <div className={`callout small ${s.last.ok ? 'lapis' : 'warn'}`}>
              {s.last.ok
                ? t('Last sent: {file}, {when}.').replace('{file}', s.last.file ?? '').replace('{when}', when(s.last.at))
                : t('The last upload failed ({when}): {error}').replace('{when}', when(s.last.at)).replace('{error}', s.last.error ?? '')}
            </div>
          )}
          {s.tested && (
            <div className={`callout small ${s.tested.ok ? 'lapis' : 'warn'}`}>
              {s.tested.ok
                ? t('Restore tested {when}: {file} was fetched, opened and read through.').replace('{when}', when(s.tested.at)).replace('{file}', s.tested.file ?? '')
                : t('The restore test failed ({when}): {error}').replace('{when}', when(s.tested.at)).replace('{error}', s.tested.error ?? '')}
              {tested && s.tested.ok && <div>{t('Made {when}. Members: {members}. Services: {services}. Archived years: {archives}.')
                .replace('{when}', when(tested.made_at)).replace('{members}', String(tested.members)).replace('{services}', String(tested.services)).replace('{archives}', String(tested.archives))}</div>}
            </div>
          )}
          <div className="row">
            <button className="btn" onClick={send} disabled={busy || !dbEncrypted}><Icon name="upload" />{doing === 'send' ? t('Sending…') : t('Send the newest backup now')}</button>
            <button className="btn" onClick={test} disabled={busy} title={t('Fetches the newest backup from the storage, opens it and reads it through. Canon’s data isn’t touched.')}><Icon name="check" />{doing === 'test' ? t('Testing…') : t('Test a restore')}</button>
            <button className="btn" onClick={() => run(load)} disabled={busy}><Icon name="list" />{t('Backups in the storage')}</button>
            <div className="grow" />
            <button className="btn ghost danger" onClick={disconnect} disabled={busy}>{t('Disconnect')}</button>
          </div>
          {files && (
            files.length ? (
              <div className="table-wrap">
                <table className="t">
                  <tbody>
                    {files.map((f) => (
                      <tr key={f.name}>
                        <td><strong>{when(f.created)}</strong><div className="small muted" style={{ overflowWrap: 'anywhere' }}>{f.name}</div></td>
                        <td className="right small muted nowrap">{mb(f.size)}</td>
                        <td className="right nowrap">
                          <button className="btn sm" onClick={() => copy(f)} disabled={busy} title={t('Copy it into Saved backups on this computer; restore it from there.')}><Icon name="download" />{t('Copy to this computer')}</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <div className="empty small">{t('No backups in the storage yet.')}</div>
          )}
        </>
      )}
    </section>
  );
}
