import React, { useCallback, useEffect, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { AuthProvider, AppRoute } from './context/AuthContext';
import { GoogleMapsEnabledProvider } from './context/GoogleMapsContext';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { HomePage } from './pages/HomePage';
import { AuthPages } from './pages/AuthPages';
import { FindRidePage } from './pages/FindRidePage';
import { PostRidePage } from './pages/PostRidePage';
import { ProviderDashboard } from './pages/ProviderDashboard';
import { SeekerDashboard } from './pages/SeekerDashboard';
import { AdminDashboard } from './pages/AdminDashboard';
import { NotificationsPage } from './pages/NotificationsPage';
import { PolicyPages } from './pages/PolicyPages';

const GOOGLE_MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() ?? '';

const VALID_ROUTES: AppRoute[] = [
  '/',
  '/find-ride',
  '/offer-ride',
  '/login',
  '/signup',
  '/forgot-password',
  '/provider-dashboard',
  '/seeker-dashboard',
  '/admin',
  '/notifications',
  '/about',
  '/contact',
  '/faq',
  '/privacy',
  '/terms',
  '/community-guidelines',
  '/cancellation-policy',
  '/safety-guidelines',
];

function getInitialRoute(): AppRoute {
  if (typeof window === 'undefined') return '/';
  const path = window.location.pathname as AppRoute;
  return VALID_ROUTES.includes(path) ? path : '/';
}

function SeatSyncShell() {
  const [route, setRoute] = useState<AppRoute>(getInitialRoute);
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [searchSeed, setSearchSeed] = useState<{ pickup: string; destination: string }>({
    pickup: '',
    destination: '',
  });

  useEffect(() => {
    const onQuotaExceeded = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setRoute(getInitialRoute());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((nextRoute: AppRoute, anchor?: string) => {
    setRoute(nextRoute);
    if (typeof window !== 'undefined' && window.location.pathname !== nextRoute) {
      window.history.pushState(null, '', nextRoute);
    }
    if (anchor) {
      setTimeout(() => {
        const el = document.getElementById(anchor);
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    }
  }, []);

  const handleSearchSavedRoute = useCallback(
    (pickup: string, destination: string) => {
      setSearchSeed({ pickup, destination });
      navigate('/find-ride');
    },
    [navigate]
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAF9] text-stone-900">
      {quotaExceeded && (
        <div
          role="status"
          className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm"
        >
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      <Navbar currentRoute={route} navigate={navigate} />
      <main className="flex-1">
        {route === '/' && <HomePage navigate={navigate} onQuickSearch={handleSearchSavedRoute} />}
        {route === '/find-ride' && (
          <FindRidePage
            key={`${searchSeed.pickup}-${searchSeed.destination}`}
            navigate={navigate}
            initialPickup={searchSeed.pickup}
            initialDestination={searchSeed.destination}
          />
        )}
        {route === '/offer-ride' && <PostRidePage navigate={navigate} />}
        {route === '/login' && <AuthPages mode="login" navigate={navigate} />}
        {route === '/signup' && <AuthPages mode="signup" navigate={navigate} />}
        {route === '/forgot-password' && <AuthPages mode="forgot" navigate={navigate} />}
        {route === '/provider-dashboard' && <ProviderDashboard navigate={navigate} />}
        {route === '/seeker-dashboard' && (
          <SeekerDashboard navigate={navigate} onSearchSavedRoute={handleSearchSavedRoute} />
        )}
        {route === '/admin' && <AdminDashboard />}
        {route === '/notifications' && <NotificationsPage navigate={navigate} />}
        {route === '/about' && <PolicyPages slug="about" navigate={navigate} />}
        {route === '/contact' && <PolicyPages slug="contact" navigate={navigate} />}
        {route === '/faq' && <PolicyPages slug="faq" navigate={navigate} />}
        {route === '/privacy' && <PolicyPages slug="privacy" navigate={navigate} />}
        {route === '/terms' && <PolicyPages slug="terms" navigate={navigate} />}
        {route === '/community-guidelines' && <PolicyPages slug="community-guidelines" navigate={navigate} />}
        {route === '/cancellation-policy' && <PolicyPages slug="cancellation-policy" navigate={navigate} />}
        {route === '/safety-guidelines' && <PolicyPages slug="safety-guidelines" navigate={navigate} />}
      </main>
      <Footer navigate={navigate} />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      {GOOGLE_MAPS_API_KEY ? (
        <APIProvider
          apiKey={GOOGLE_MAPS_API_KEY}
          libraries={['marker', 'routes']}
          language="en"
          region="IN"
        >
          <GoogleMapsEnabledProvider value={true}>
            <SeatSyncShell />
          </GoogleMapsEnabledProvider>
        </APIProvider>
      ) : (
        <GoogleMapsEnabledProvider value={false}>
          <SeatSyncShell />
        </GoogleMapsEnabledProvider>
      )}
    </AuthProvider>
  );
}
