// For administrators, on every page: automatic backups, or the copies to Google Drive, are failing (0.22.0).
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useApi } from '../api.ts';
import { useI18n } from '../i18n.tsx';
import { dateLocale } from '../../shared/languages.ts';
import { useSession } from './ui.tsx';
import { Icon } from './icons.tsx';

interface Trouble { backup: { since: string; error: string } | null; drive: { since: string; error: string } | null; last: string | null }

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
  if (!isAdmin || !s || (!s.backup && !s.drive)) return null;
  const when = (iso: string) => new Date(iso).toLocaleString(dateLocale(lang), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const f = (s.backup ?? s.drive)!;
  return (
    <div className="banner-danger no-print" role="alert">
      <Icon name="alert" />
      <div className="grow">
        <strong>{s.backup ? t('Automatic backups have been failing since {when}.').replace('{when}', when(f.since)) : t('Backups have not reached Google Drive since {when}.').replace('{when}', when(f.since))}</strong>{' '}
        {f.error}{s.backup && s.last ? ` ${t('The last backup was made on {when}.').replace('{when}', when(s.last))}` : ''}
      </div>
      <Link className="btn sm" to="/settings?tab=backups">{t('Open Backups')}</Link>
    </div>
  );
}
