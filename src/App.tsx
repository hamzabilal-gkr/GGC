import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from './lib/firebase.ts';
import {
  checkStudentSessionVersion,
  isStudentLoginInProgress,
  loadPublicBootstrapFromFirestore,
  signOutFirebase,
  toAuthSessionUser,
} from './lib/firestoreApi.ts';
import { STATIC_PUBLIC_BOOTSTRAP } from './lib/staticFallback.ts';
import { Header, type AppRoute } from './components/Header.tsx';
import { Footer } from './components/Footer.tsx';
import {
  AboutPage,
  HomePage,
  NoticeBoardPage,
} from './components/PublicPages.tsx';
import { StudentPortal } from './components/StudentPortal.tsx';
import { AdminPanel } from './components/AdminPanel.tsx';
import type {
  AuthSessionUser,
  PublicBootstrapPayload,
} from './types.ts';

function routeFromHash(): AppRoute {
  const hash = window.location.hash.replace(/^#\/?/, '').trim().toLowerCase();
  const valid: AppRoute[] = [
    'home',
    'about',
    'notices',
    'portal',
    'admin',
  ];
  return valid.includes(hash as AppRoute) ? (hash as AppRoute) : 'home';
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(routeFromHash);
  const [publicData, setPublicData] = useState<PublicBootstrapPayload | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [user, setUser] = useState<AuthSessionUser | null>(null);
  const [portalSessionNotice, setPortalSessionNotice] = useState('');
  const [loadError, setLoadError] = useState('');

  const navigate = useCallback((nextRoute: AppRoute) => {
    setRoute(nextRoute);
    window.location.hash = nextRoute === 'home' ? '' : `#/${nextRoute}`;
  }, []);

  const refreshPublicData = useCallback(async () => {
    try {
      const data = await loadPublicBootstrapFromFirestore();
      setPublicData(data);
      setLoadError('');
    } catch {
      setPublicData((prev) => prev || STATIC_PUBLIC_BOOTSTRAP);
      setLoadError('');
    }
  }, []);

  useEffect(() => {
    void refreshPublicData();

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      try {
        const sessionUser = await toAuthSessionUser(fbUser);
        if (sessionUser && sessionUser.role === 'student' && !isStudentLoginInProgress()) {
          const check = await checkStudentSessionVersion();
          if (!check.valid) {
            await signOutFirebase().catch(() => undefined);
            setUser(null);
            setPortalSessionNotice(
              'The Student Portal access code was changed. Please sign in with the new access code.',
            );
            return;
          }
        }
        setUser(sessionUser);
      } catch {
        setUser(null);
      } finally {
        setAuthReady(true);
      }
    });

    const onHashChange = () => setRoute(routeFromHash());
    window.addEventListener('hashchange', onHashChange);
    return () => {
      unsubscribe();
      window.removeEventListener('hashchange', onHashChange);
    };
  }, [refreshPublicData]);

  const handleAuthenticated = (nextUser: AuthSessionUser) => {
    setPortalSessionNotice('');
    setUser(nextUser);
  };

  const handleLogout = async () => {
    try {
      await signOutFirebase();
    } catch {
      // Clear local session regardless
    }
    setUser(null);
  };

  const handleStudentSessionExpired = useCallback(async () => {
    try {
      await signOutFirebase();
    } catch {
      // Clear local session regardless
    }
    setPortalSessionNotice(
      'The Student Portal access code was changed. Please sign in with the new access code.',
    );
    setUser(null);
  }, []);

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

  const { siteContent, publicNotices } = publicData;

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
            onNavigate={navigate}
          />
        )}
        {route === 'about' && <AboutPage siteContent={siteContent} onNavigate={navigate} />}
        {route === 'notices' && <NoticeBoardPage notices={publicNotices} onNavigate={navigate} />}
        {route === 'portal' && (
          <StudentPortal
            emblemImageUrl={siteContent.emblemImageUrl}
            authReady={authReady}
            user={user}
            sessionNotice={portalSessionNotice}
            onClearSessionNotice={() => setPortalSessionNotice('')}
            onSessionExpired={() => void handleStudentSessionExpired()}
            onAuthenticated={handleAuthenticated}
            onLogout={() => void handleLogout()}
            onNavigate={navigate}
          />
        )}
        {route === 'admin' && (
          <AdminPanel
            emblemImageUrl={siteContent.emblemImageUrl}
            authReady={authReady}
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
