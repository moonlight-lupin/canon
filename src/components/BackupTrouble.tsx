// For administrators, on every page: automatic backups, or the copies to Google Drive or the backup storage, are
// failing (0.22.0; the storage 0.23.0).
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useApi } from '../api.ts';
import { useI18n } from '../i18n.tsx';
import { dateLocale } from '../../shared/languages.ts';
import { useSession } from './ui.tsx';
import { Icon } from './icons.tsx';

interface Failing { since: string; error: string }
interface Trouble { backup: Failing | null; drive: Failing | null; s3: Failing | null; last: string | null }

export function BackupTroubleBanner() {
  const { t, lang } = useI18n();
  const { isAdmin } = useSession();
  const st = useApi<Trouble>(isAdmin ? '/backups/trouble' : null);
  // a tab left open hears of a new failure, and of its end
  const { reload } = st;
  useEffect(() => {
    if (!isAdmin) return;
    const timer = setInterval(reload, 5 * 60_000);
    return () => clearInterval(timer);
  }, [isAdmin, reload]);
  const s = st.data;
  if (!isAdmin || !s || (!s.backup && !s.drive && !s.s3)) return null;
  const when = (iso: string) => new Date(iso).toLocaleString(dateLocale(lang), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  return (
    <div className="banner-danger no-print" role="alert">
      <Icon name="alert" />
      <div className="grow">
        {s.backup && <div><strong>{t('Automatic backups have been failing since {when}.').replace('{when}', when(s.backup.since))}</strong> {s.backup.error}{s.last ? ` ${t('The last backup was made on {when}.').replace('{when}', when(s.last))}` : ''}</div>}
        {s.drive && <div><strong>{t('Backups have not reached Google Drive since {when}.').replace('{when}', when(s.drive.since))}</strong> {s.drive.error}</div>}
        {s.s3 && <div><strong>{t('Backups have not reached the backup storage since {when}.').replace('{when}', when(s.s3.since))}</strong> {s.s3.error}</div>}
      </div>
      <Link className="btn sm" to="/settings?tab=backups">{t('Open Backups')}</Link>
    </div>
  );
}
