import { useCallback, useEffect, useState } from 'react';
import { apiRequest, setAuthToken } from './lib/api.ts';
import { STATIC_PUBLIC_BOOTSTRAP } from './data/staticFallback.ts';
import { Header, type AppRoute } from './components/Header.tsx';
import { Footer } from './components/Footer.tsx';
import {
  AboutPage,
  AdmissionsPage,
  ContactPage,
  HomePage,
  NoticeBoardPage,
  ProgramsPage,
  RulesPage,
} from './components/PublicPages.tsx';
import { StudentPortal } from './components/StudentPortal.tsx';
import { AdminPanel } from './components/AdminPanel.tsx';
import type {
  AuthSessionUser,
  AuthStatusResponse,
  PublicBootstrapPayload,
} from './types.ts';

function routeFromHash(): AppRoute {
  const hash = window.location.hash.replace(/^#\/?/, '').trim().toLowerCase();
  const valid: AppRoute[] = [
    'home',
    'about',
    'programs',
    'admissions',
    'rules',
    'notices',
    'contact',
    'portal',
    'admin',
  ];
  return valid.includes(hash as AppRoute) ? (hash as AppRoute) : 'home';
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(routeFromHash);
  const [publicData, setPublicData] = useState<PublicBootstrapPayload | null>(null);
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse>({
    hasAdmin: false,
    adminEnvConfigured: false,
    studentCodeConfigured: false,
    authenticated: false,
    user: null,
  });
  const [user, setUser] = useState<AuthSessionUser | null>(null);
  const [backendAvailable, setBackendAvailable] = useState<boolean>(true);
  const [loadError, setLoadError] = useState('');

  const navigate = useCallback((nextRoute: AppRoute) => {
    setRoute(nextRoute);
    window.location.hash = nextRoute === 'home' ? '' : `#/${nextRoute}`;
  }, []);

  const refreshPublicData = useCallback(async () => {
    try {
      const data = await apiRequest<PublicBootstrapPayload>('/api/public/bootstrap');
      if (!data || !data.siteContent) {
        throw new Error('Backend API unavailable');
      }
      setPublicData(data);
      setBackendAvailable(true);
      setLoadError('');
    } catch {
      setPublicData((prev) => prev || STATIC_PUBLIC_BOOTSTRAP);
      setBackendAvailable(false);
      setLoadError('');
    }
  }, []);

  const refreshAuthStatus = useCallback(async () => {
    try {
      const status = await apiRequest<AuthStatusResponse>('/api/auth/status');
      setAuthStatus(status);
      setUser(status.user);
    } catch {
      // Ignore auth status failure on initial load
    }
  }, []);

  useEffect(() => {
    void refreshPublicData();
    void refreshAuthStatus();

    const onHashChange = () => setRoute(routeFromHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [refreshPublicData, refreshAuthStatus]);

  const handleAuthenticated = (nextUser: AuthSessionUser) => {
    setUser(nextUser);
    void refreshAuthStatus();
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Clear local session regardless
    }
    setAuthToken(null);
    setUser(null);
    void refreshAuthStatus();
  };

  if (loadError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8F7F0] p-6">
        <div className="max-w-md w-full bg-white border border-red-200 rounded-md p-6 text-center space-y-3">
          <h1 className="font-serif text-xl font-bold text-[#174D32]">
            Government Graduate College Ghakhar Mandi
          </h1>
          <p className="text-sm text-red-700">{loadError}</p>
          <button
            type="button"
            onClick={() => void refreshPublicData()}
            className="px-4 py-2 rounded-md bg-[#174D32] text-white text-sm font-semibold"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!publicData) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8F7F0] text-sm text-[#174D32]">
        Loading Government Graduate College Ghakhar Mandi...
      </div>
    );
  }

  const { siteContent, semesters, subjects, publicNotices } = publicData;

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F7F0] text-[#17281F]">
      <Header
        currentRoute={route}
        onNavigate={navigate}
        emblemImageUrl={siteContent.emblemImageUrl}
      />

      <main className="flex-1">
        {route === 'home' && (
          <HomePage
            siteContent={siteContent}
            semesters={semesters}
            subjects={subjects}
            notices={publicNotices}
            onNavigate={navigate}
          />
        )}
        {route === 'about' && <AboutPage siteContent={siteContent} />}
        {route === 'programs' && (
          <ProgramsPage
            semesters={semesters}
            subjects={subjects}
            onNavigate={navigate}
          />
        )}
        {route === 'admissions' && <AdmissionsPage siteContent={siteContent} />}
        {route === 'rules' && <RulesPage siteContent={siteContent} />}
        {route === 'notices' && <NoticeBoardPage notices={publicNotices} />}
        {route === 'contact' && <ContactPage siteContent={siteContent} />}
        {route === 'portal' && (
          <StudentPortal
            emblemImageUrl={siteContent.emblemImageUrl}
            studentCodeConfigured={authStatus.studentCodeConfigured}
            backendAvailable={backendAvailable}
            user={user}
            onAuthenticated={handleAuthenticated}
            onLogout={() => void handleLogout()}
            onNavigate={navigate}
          />
        )}
        {route === 'admin' && (
          <AdminPanel
            emblemImageUrl={siteContent.emblemImageUrl}
            hasAdmin={authStatus.hasAdmin}
            adminEnvConfigured={authStatus.adminEnvConfigured}
            backendAvailable={backendAvailable}
            user={user}
            onAuthenticated={handleAuthenticated}
            onLogout={() => void handleLogout()}
            onPublicDataChanged={() => void refreshPublicData()}
            onNavigate={navigate}
          />
        )}
      </main>

      <Footer siteContent={siteContent} onNavigate={navigate} />
    </div>
  );
}
