import { useState, type ReactNode } from 'react';
import {
  BookOpen,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  Network,
  Search,
  ServerCog,
  ShieldCheck,
  UserCircle2,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { BrandMark } from './BrandMark';
import type { AppRoute } from './LandingPage';

interface AppShellProps {
  route: AppRoute;
  onNavigate: (route: AppRoute) => void;
  children: ReactNode;
}

interface NavItem {
  id: AppRoute;
  label: string;
  section: 'workspace' | 'developers' | 'governance';
  icon: typeof LayoutDashboard;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview', section: 'workspace', icon: LayoutDashboard },
  { id: 'search', label: 'Domain Search', section: 'workspace', icon: Search },
  { id: 'domains', label: 'My Domains', section: 'workspace', icon: Globe },
  { id: 'network', label: 'Name Network', section: 'workspace', icon: Network },
  { id: 'api', label: 'Developer API', section: 'developers', icon: BookOpen },
  { id: 'deploy', label: 'Setup & Deploy', section: 'developers', icon: ServerCog },
  { id: 'account', label: 'Account & Auth', section: 'governance', icon: UserCircle2 },
  { id: 'admin', label: 'Admin Console', section: 'governance', icon: ShieldCheck },
];

const ROUTE_TITLES: Record<AppRoute, { group: string; title: string }> = {
  landing: { group: 'TREVORA DNS', title: 'Home' },
  overview: { group: 'Workspace', title: 'Overview' },
  search: { group: 'Inspection', title: 'Domain Search & Live DNS' },
  domains: { group: 'TREVORA Domains', title: 'Public Domain Zones' },
  network: { group: 'TREVORA Name Network', title: 'Experimental Registry' },
  api: { group: 'Developers', title: 'API Documentation' },
  deploy: { group: 'Operations', title: 'Setup & Deployment' },
  account: { group: 'Identity', title: 'Account & Authentication' },
  admin: { group: 'Governance', title: 'Admin Console' },
};

export function AppShell({ route, onNavigate, children }: AppShellProps) {
  const { firebaseUser, profile, isAdmin, signInWithGoogle, logout } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const handleSelect = (target: AppRoute) => {
    onNavigate(target);
    setDrawerOpen(false);
  };

  const routeMeta = ROUTE_TITLES[route];

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800/80 shrink-0">
        <button
          type="button"
          onClick={() => handleSelect('landing')}
          className="flex items-center gap-2.5 text-sm font-display font-bold tracking-tight text-white whitespace-nowrap"
        >
          <BrandMark size={22} />
          <span>TREVORA DNS</span>
        </button>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          className="lg:hidden p-1.5 text-slate-400 hover:text-white rounded-md"
          aria-label="Close navigation menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-6">
        {(['workspace', 'developers', 'governance'] as const).map((section) => {
          const items = NAV_ITEMS.filter((i) => i.section === section);
          const heading =
            section === 'workspace'
              ? 'Workspace'
              : section === 'developers'
                ? 'Developers'
                : 'Governance';
          return (
            <div key={section}>
              <p className="px-3 mb-2 text-[11px] font-semibold text-slate-500">{heading}</p>
              <ul className="space-y-0.5">
                {items.map((item) => {
                  const Icon = item.icon;
                  const active = route === item.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => handleSelect(item.id)}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                          active
                            ? item.id === 'network'
                              ? 'bg-[#7C5CFF]/15 text-[#C5B7FF]'
                              : 'bg-[#2F6BFF]/15 text-[#9BB8FF]'
                            : 'text-slate-300 hover:text-white hover:bg-white/5'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span className="truncate">{item.label}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-800/80 shrink-0">
        {firebaseUser ? (
          <div className="space-y-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-white truncate">
                {profile?.displayName || firebaseUser.displayName || 'Account'}
              </p>
              <p className="text-xs text-slate-400 truncate">
                {isAdmin ? 'Administrator' : 'Member'}
                <span aria-hidden="true"> · </span>
                <span>{firebaseUser.email}</span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => void logout()}
              className="w-full flex items-center justify-center gap-2 py-2 text-xs font-medium text-slate-300 hover:text-white border border-slate-800 hover:border-slate-700 rounded-lg transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign out</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="w-full py-2.5 px-3 text-xs font-semibold text-white bg-[#2F6BFF] hover:bg-[#4F85FF] rounded-lg transition-colors whitespace-nowrap"
          >
            Sign in with Google
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#060A17] text-[#E6ECFF] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:fixed lg:inset-y-0 bg-[#0B1124] border-r border-slate-800/80 z-30">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] h-full bg-[#0B1124] border-r border-slate-800 flex flex-col">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 h-16 bg-[#060A17]/90 backdrop-blur-md border-b border-slate-800/80 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-slate-300 hover:text-white rounded-lg hover:bg-white/5"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-400 whitespace-nowrap">
                {routeMeta.group}
              </span>
              <span className="hidden sm:inline text-slate-600" aria-hidden="true">
                /
              </span>
              <h1 className="font-display font-semibold text-white truncate">{routeMeta.title}</h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {!firebaseUser && (
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#2F6BFF] hover:bg-[#4F85FF] rounded-lg transition-colors whitespace-nowrap"
              >
                Sign in
              </button>
            )}
            {firebaseUser && (
              <button
                type="button"
                onClick={() => handleSelect('search')}
                className="px-3.5 py-2 text-xs font-medium text-slate-200 hover:text-white bg-[#0F1730] border border-slate-700/70 rounded-lg transition-colors whitespace-nowrap"
              >
                New lookup
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-8 py-8">{children}</main>
      </div>
    </div>
  );
}
