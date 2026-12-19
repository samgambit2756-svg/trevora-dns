import { useCallback, useEffect, useState } from 'react';
import { AccountView } from './components/AccountView';
import { AdminDashboardView } from './components/AdminDashboardView';
import { ApiDocsView } from './components/ApiDocsView';
import { AppShell } from './components/AppShell';
import { DomainSearchView } from './components/DomainSearchView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingPage, type AppRoute } from './components/LandingPage';
import { NameNetworkView } from './components/NameNetworkView';
import { OverviewView } from './components/OverviewView';
import { PublicDomainsView } from './components/PublicDomainsView';
import { SetupDeployView } from './components/SetupDeployView';
import { AuthProvider, useAuth } from './contexts/AuthContext';

const VALID_ROUTES: AppRoute[] = [
  'landing',
  'overview',
  'search',
  'domains',
  'network',
  'api',
  'deploy',
  'account',
  'admin',
];

function parseHashRoute(): AppRoute {
  const hash = window.location.hash.replace(/^#\/?/, '').split('?')[0] as AppRoute;
  return VALID_ROUTES.includes(hash) ? hash : 'landing';
}

function TrevoraApp() {
  const { firebaseUser, authReady } = useAuth();
  const [route, setRoute] = useState<AppRoute>(() => parseHashRoute());
  const [searchQuery, setSearchQuery] = useState<string | undefined>(undefined);

  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseHashRoute());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const handleNavigate = useCallback((nextRoute: AppRoute, query?: string) => {
    setSearchQuery(query);
    setRoute(nextRoute);
    window.location.hash = nextRoute === 'landing' ? '' : `#/${nextRoute}`;
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#060A17] flex items-center justify-center">
        <div className="text-sm font-display text-slate-400">Loading TREVORA DNS...</div>
      </div>
    );
  }

  if (route === 'landing') {
    return (
      <LandingPage
        isAuthenticated={Boolean(firebaseUser)}
        onNavigate={handleNavigate}
      />
    );
  }

  return (
    <AppShell route={route} onNavigate={handleNavigate}>
      {route === 'overview' && <OverviewView onNavigate={handleNavigate} />}
      {route === 'search' && (
        <DomainSearchView initialQuery={searchQuery} onNavigate={handleNavigate} />
      )}
      {route === 'domains' && <PublicDomainsView />}
      {route === 'network' && <NameNetworkView />}
      {route === 'api' && <ApiDocsView />}
      {route === 'deploy' && <SetupDeployView />}
      {route === 'account' && <AccountView />}
      {route === 'admin' && <AdminDashboardView />}
    </AppShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <TrevoraApp />
      </AuthProvider>
    </ErrorBoundary>
  );
}
