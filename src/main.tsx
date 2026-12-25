import { StrictMode, Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import './styles.css';
import { api, onUnauthorised, setCsrf, useApi } from './api.ts';
import { ChurchLanguages, I18nProvider, useI18n, initialLang, loadLocale } from './i18n.tsx';
import type { Settings } from './types-client.ts';
import { allows, pageModule, type Access, type PermModule } from '../shared/permissions.ts';
import { Loading, SessionCtx, ToastProvider, setChurchZone, type SessionUser } from './components/ui.tsx';
import { Layout } from './components/Layout.tsx';
import Login from './pages/Login.tsx';

const Dashboard = lazy(() => import('./pages/Dashboard.tsx'));
const SelfService = lazy(() => import('./pages/self/SelfService.tsx'));
const ClaimsSelf = lazy(() => import('./pages/self/Claims.tsx'));
const TwoStepRequired = lazy(() => import('./pages/TwoStepRequired.tsx'));
const PasswordChangeRequired = lazy(() => import('./pages/PasswordChangeRequired.tsx'));
const Services = lazy(() => import('./pages/Services.tsx'));
const ServiceEditor = lazy(() => import('./pages/ServiceEditor.tsx'));
const Members = lazy(() => import('./pages/Members.tsx'));
const Coworkers = lazy(() => import('./pages/Coworkers.tsx'));
const Groups = lazy(() => import('./pages/Groups.tsx'));
const Volunteers = lazy(() => import('./pages/Volunteers.tsx'));
const Library = lazy(() => import('./pages/Library.tsx'));
const Templates = lazy(() => import('./pages/Templates.tsx'));
const Presentation = lazy(() => import('./pages/Presentation.tsx'));
const BulletinTemplates = lazy(() => import('./pages/presentation/BulletinTemplates.tsx').then((m) => ({ default: m.BulletinTemplatesPage })));
const SlideTemplates = lazy(() => import('./pages/Presentation.tsx').then((m) => ({ default: m.SlideTemplatesPage })));
const Settings = lazy(() => import('./pages/Settings.tsx'));
const Records = lazy(() => import('./pages/Records.tsx'));
const Meetings = lazy(() => import('./pages/Meetings.tsx'));
const Calendar = lazy(() => import('./pages/Calendar.tsx'));
const MeetingPage = lazy(() => import('./pages/meetings/MeetingPage.tsx'));
const RecordEditor = lazy(() => import('./pages/records/RecordEditor.tsx').then((m) => ({ default: m.RecordEditor })));
const CashDeclaration = lazy(() => import('./pages/records/CashCount.tsx').then((m) => ({ default: m.CashDeclaration })));
const Reports = lazy(() => import('./pages/Reports.tsx'));
const VisitorCardsPrint = lazy(() => import('./pages/VisitorForm.tsx').then((m) => ({ default: m.VisitorCardsPrint })));
const OfferingsMonth = lazy(() => import('./pages/reports/OfferingsTab.tsx').then((m) => ({ default: m.OfferingsMonth })));
const Bulletin = lazy(() => import('./outputs/Bulletin.tsx'));
const Slides = lazy(() => import('./outputs/Slides.tsx'));
const RunSheet = lazy(() => import('./outputs/RunSheet.tsx'));
const SheetMusic = lazy(() => import('./outputs/SheetMusic.tsx'));
const Share = lazy(() => import('./outputs/Share.tsx'));
const UploadPage = lazy(() => import('./outputs/UploadPage.tsx'));
const Onboarding = lazy(() => import('./pages/Onboarding.tsx'));
const About = lazy(() => import('./pages/About.tsx'));
const Guide = lazy(() => import('./pages/Guide.tsx'));
const Lending = lazy(() => import('./pages/resources/Lending.tsx'));
const LendingCopy = lazy(() => import('./pages/resources/Lending.tsx').then((m) => ({ default: m.CopyPage })));
const Equipment = lazy(() => import('./pages/resources/Equipment.tsx'));
const Bookkeeping = lazy(() => import('./pages/bookkeeping/Bookkeeping.tsx'));
const EquipmentItem = lazy(() => import('./pages/resources/Equipment.tsx').then((m) => ({ default: m.ItemPage })));
const LabelsPage = lazy(() => import('./pages/resources/common.tsx').then((m) => ({ default: m.LabelsPage })));

interface Me {
  user: SessionUser | null;
  csrf: string | null;
  needsSetup: boolean;
}

function App() {
  const [me, setMe] = useState<Me | null>(null);
  const { setLang } = useI18n();
  const loc = useLocation();

  const refresh = useCallback(async () => {
    const m = await api.get<Me>('/me');
    setCsrf(m.csrf);
    if (m.user?.lang) setLang(m.user.lang);
    setMe(m);
  }, [setLang]);

  useEffect(() => {
    refresh().catch(() => setMe({ user: null, csrf: null, needsSetup: false }));
    return onUnauthorised(() => setMe((m) => (m ? { ...m, user: null } : m)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Public share pages need no session: the team's (/share/…) and the attendees' bulletin (/b/…).
  if (loc.pathname.startsWith('/share/') || loc.pathname.startsWith('/b/') || loc.pathname.startsWith('/upload/')) {
    return (
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/share/:token/*" element={<Share />} />
          <Route path="/b/:token/*" element={<Share attendee />} />
          <Route path="/upload/:token" element={<UploadPage />} />
        </Routes>
      </Suspense>
    );
  }
  // expense claims on a phone: claimants and approvers (signed in to Canon, or by an e-mailed code)
  if (loc.pathname.startsWith('/self/claims')) {
    return (
      <Suspense fallback={<Loading />}>
        <ClaimsSelf />
      </Suspense>
    );
  }
  // lending library self-service: members on their phones, no account; a copy's QR label when not signed in
  if (loc.pathname.startsWith('/self/') || (me && !me.user && /^\/lending\/copy\/[^/]+$/.test(loc.pathname))) {
    return (
      <Suspense fallback={<Loading />}>
        <SelfService />
      </Suspense>
    );
  }
  if (!me) return <Loading />;
  if (!me.user) return <Login needsSetup={me.needsSetup} onDone={refresh} />;

  const logout = async () => {
    await api.post('/logout').catch(() => {});
    setCsrf(null);
    setMe({ user: null, csrf: null, needsSetup: false });
  };
  return <Authed user={me.user} logout={logout} refresh={refresh} />;
}

function Authed({ user, logout, refresh }: { user: SessionUser; logout: () => void; refresh: () => Promise<void> }) {
  const { data: settings, reload: reloadSettings } = useApi<Settings>('/settings');
  // "today" everywhere in the app is the church's date (Settings → Church → Time zone)
  setChurchZone(settings?.time_zone);
  // the role decides what each page may change: the page's module (shared/permissions.ts), as on the server
  const loc = useLocation();
  const role = user.role_def;
  const isAdmin = !!role?.admin;
  const can = (m: PermModule, a: Access) => allows(role, m, a);
  const page = pageModule(loc.pathname);
  const canEdit = isAdmin || (page !== null && page !== 'admin' && can(page, 'edit'));
  if (!settings) return <Loading />;
  // First run: an administrator chooses the church's languages and imports Bibles.
  if (!settings.onboarded && user.role_def?.admin && !user.must_change_password) {
    return (
      <Suspense fallback={<Loading />}>
        <Onboarding settings={settings} onDone={reloadSettings} />
      </Suspense>
    );
  }
  // the church requires two-step sign-in (for everyone, or administrators) and this account hasn't set it up yet
  const sec = settings.security ?? {};
  const mustSetUpTwoStep = !user.totp_enabled && (!!sec.require_all_2fa || (!!sec.require_admin_2fa && isAdmin));
  return (
    <SessionCtx.Provider value={{ user, canEdit, isAdmin, can, logout, refresh, settings, reloadSettings }}>
     <ChurchLanguages langs={settings.languages}>
      <Suspense fallback={<Loading />}>
        {user.must_change_password ? <PasswordChangeRequired /> : mustSetUpTwoStep ? <TwoStepRequired everyone={!!sec.require_all_2fa} /> : (
        <Routes>
          {/* Full-screen outputs (no app chrome) */}
          <Route path="/services/:id/bulletin" element={<Bulletin />} />
          <Route path="/records/:id/declaration" element={<CashDeclaration />} />
          <Route path="/reports/offerings/:month" element={<OfferingsMonth />} />
          <Route path="/services/:id/visitor-cards" element={<VisitorCardsPrint />} />
          <Route path="/services/:id/slides" element={<Slides />} />
          <Route path="/services/:id/runsheet" element={<RunSheet />} />
          <Route path="/services/:id/sheet-music" element={<SheetMusic />} />
          <Route path="/lending/labels" element={<LabelsPage kind="lending" />} />
          <Route path="/equipment/labels" element={<LabelsPage kind="equipment" />} />
          <Route element={<Layout />}>
            <Route index element={<Dashboard />} />
            <Route path="services" element={<Services />} />
            <Route path="services/:id" element={<ServiceEditor />} />
            <Route path="records" element={<Records />} />
            <Route path="records/:id" element={<RecordEditor />} />
            <Route path="reports" element={<Reports />} />
            <Route path="members" element={<Members />} />
            <Route path="coworkers" element={<Coworkers />} />
            <Route path="groups" element={<Groups />} />
            <Route path="meetings" element={<Meetings />} />
            <Route path="calendar" element={<Calendar />} />
            <Route path="meetings/:id" element={<MeetingPage />} />
            <Route path="volunteers" element={<Volunteers />} />
            <Route path="library" element={<Library />} />
            <Route path="lending" element={<Lending />} />
            <Route path="lending/copy/:number" element={<LendingCopy />} />
            <Route path="equipment" element={<Equipment />} />
            <Route path="equipment/item/:number" element={<EquipmentItem />} />
            <Route path="bookkeeping" element={<Bookkeeping />} />
            <Route path="templates" element={<Templates />} />
            <Route path="presentation" element={<Presentation />} />
            <Route path="bulletin-templates" element={<BulletinTemplates />} />
            <Route path="slide-templates" element={<SlideTemplates />} />
            <Route path="settings" element={<Settings />} />
            <Route path="about" element={<About />} />
            <Route path="guide" element={<Guide />} />
            <Route path="login" element={<Navigate to="/" replace />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
        )}
      </Suspense>
     </ChurchLanguages>
    </SessionCtx.Provider>
  );
}

// Canon was updated while this page was open: the scripts it knows are gone, so it is loaded afresh (once)
window.addEventListener('vite:preloadError', () => {
  const last = Number(sessionStorage.getItem('canon.reloaded') ?? 0);
  if (Date.now() - last < 60_000) return;
  sessionStorage.setItem('canon.reloaded', String(Date.now()));
  window.location.reload();
});

// the interface language's words first, so the first screen is not English for a moment
await loadLocale(initialLang()).catch(() => undefined);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <I18nProvider>
      <ToastProvider>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </ToastProvider>
    </I18nProvider>
  </StrictMode>,
);
