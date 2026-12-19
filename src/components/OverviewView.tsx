import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  listMyExpNames,
  listMyPublicDomains,
  listNamespaces,
} from '../services/firestoreService';
import type {
  ExperimentalName,
  ExperimentalNamespace,
  ManagedPublicDomain,
} from '../types/dns';
import type { AppRoute } from './LandingPage';

interface OverviewViewProps {
  onNavigate: (route: AppRoute, query?: string) => void;
}

export function OverviewView({ onNavigate }: OverviewViewProps) {
  const { firebaseUser, isAdmin, signInWithGoogle } = useAuth();
  const [domains, setDomains] = useState<ManagedPublicDomain[]>([]);
  const [expNames, setExpNames] = useState<ExperimentalName[]>([]);
  const [namespaces, setNamespaces] = useState<ExperimentalNamespace[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const nsList = await listNamespaces();
        if (!active) return;
        setNamespaces(nsList);

        if (firebaseUser) {
          const [dList, eList] = await Promise.all([
            listMyPublicDomains(firebaseUser.uid),
            listMyExpNames(firebaseUser.uid),
          ]);
          if (!active) return;
          setDomains(dList);
          setExpNames(eList);
        } else {
          setDomains([]);
          setExpNames([]);
        }
      } catch (err) {
        console.warn('Overview load issue:', err);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [firebaseUser]);

  const totalRecords =
    domains.reduce((sum, d) => sum + (d.recordCount || 0), 0) +
    expNames.reduce((sum, n) => sum + (n.recordCount || 0), 0);

  return (
    <div className="space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-display font-bold text-white tracking-tight">
            {firebaseUser ? 'Workspace summary' : 'Welcome to TREVORA DNS'}
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            {firebaseUser
              ? 'Live overview of your tracked public DNS blueprints and experimental Name Network entries.'
              : 'Run public DNS & RDAP lookups anytime, or sign in to save domains and register experimental names.'}
          </p>
        </div>
        {!firebaseUser && (
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="px-4 py-2.5 text-sm font-semibold text-white bg-[#2F6BFF] hover:bg-[#4F85FF] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Sign in with Google
          </button>
        )}
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#0B1124] border border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-[#4F85FF]">Tracked public domains</p>
          <p className="text-3xl font-mono font-semibold text-white tabular-nums mt-2">
            {loading ? '—' : firebaseUser ? domains.length : 0}
          </p>
        </div>
        <div className="bg-[#0B1124] border border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-[#9980FF]">Experimental names</p>
          <p className="text-3xl font-mono font-semibold text-white tabular-nums mt-2">
            {loading ? '—' : firebaseUser ? expNames.length : 0}
          </p>
        </div>
        <div className="bg-[#0B1124] border border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-400">Managed DNS records</p>
          <p className="text-3xl font-mono font-semibold text-white tabular-nums mt-2">
            {loading ? '—' : totalRecords}
          </p>
        </div>
        <div className="bg-[#0B1124] border border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-400">Enabled suffixes</p>
          <p className="text-3xl font-mono font-semibold text-white tabular-nums mt-2">
            {loading ? '—' : namespaces.filter((n) => n.enabled).length}
          </p>
        </div>
      </div>

      {/* Two-product lists */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-[#0B1124] border border-slate-800 rounded-xl p-6 flex flex-col">
          <div className="flex items-start justify-between gap-4 mb-5">
            <div>
              <p className="text-xs font-medium text-[#4F85FF] mb-1">Public internet DNS</p>
              <h3 className="text-lg font-display font-semibold text-white">TREVORA Domains</h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('domains')}
              className="text-xs font-medium text-[#4F85FF] hover:text-white inline-flex items-center gap-1 whitespace-nowrap"
            >
              <span>Manage</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {!firebaseUser ? (
            <p className="text-sm text-slate-400 py-4">
              Sign in to track public domains, edit DNS record blueprints, and verify them against
              live resolvers.
            </p>
          ) : domains.length === 0 ? (
            <div className="py-6 text-sm text-slate-400">
              No public domains tracked yet. Add a domain you own to manage DNS blueprints and run
              live verification checks.
            </div>
          ) : (
            <ul className="divide-y divide-slate-800/70">
              {domains.slice(0, 5).map((d) => (
                <li key={d.id} className="py-3 flex items-center justify-between gap-4 text-sm">
                  <span className="font-mono text-white truncate">{d.fqdn}</span>
                  <span className="text-xs text-slate-400 tabular-nums whitespace-nowrap shrink-0">
                    {d.recordCount} records · {d.verificationStatus}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="bg-[#0B1124] border border-slate-800 rounded-xl p-6 flex flex-col">
          <div className="flex items-start justify-between gap-4 mb-5">
            <div>
              <p className="text-xs font-medium text-[#9980FF] mb-1">Experimental database</p>
              <h3 className="text-lg font-display font-semibold text-white">
                TREVORA Name Network
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('network')}
              className="text-xs font-medium text-[#9980FF] hover:text-white inline-flex items-center gap-1 whitespace-nowrap"
            >
              <span>Open registry</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {!firebaseUser ? (
            <p className="text-sm text-slate-400 py-4">
              Sign in to claim unique experimental hostnames under{' '}
              <span className="font-mono text-slate-200">.trevora</span>,{' '}
              <span className="font-mono text-slate-200">.tvr</span>,{' '}
              <span className="font-mono text-slate-200">.netlab</span>, or{' '}
              <span className="font-mono text-slate-200">.localmesh</span>.
            </p>
          ) : expNames.length === 0 ? (
            <div className="py-6 text-sm text-slate-400">
              No experimental names registered yet. Claim your first custom name inside
              TREVORA&apos;s non-ICANN database.
            </div>
          ) : (
            <ul className="divide-y divide-slate-800/70">
              {expNames.slice(0, 5).map((n) => (
                <li key={n.id} className="py-3 flex items-center justify-between gap-4 text-sm">
                  <span className="font-mono text-white truncate">{n.fqdn}</span>
                  <span className="text-xs text-slate-400 tabular-nums whitespace-nowrap shrink-0">
                    {n.recordCount} records · {n.status}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Quick Links */}
      <section className="pt-4 border-t border-slate-800/80 grid grid-cols-1 md:grid-cols-3 gap-6 text-sm">
        <button
          type="button"
          onClick={() => onNavigate('search', 'example.com')}
          className="text-left p-5 bg-[#0B1124]/60 hover:bg-[#0F1730] border border-slate-800 rounded-xl transition-colors"
        >
          <p className="font-semibold text-white mb-1">Inspect a public domain</p>
          <p className="text-xs text-slate-400 leading-relaxed">
            Run a live RDAP registration check and DNS lookup against global resolvers.
          </p>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('api')}
          className="text-left p-5 bg-[#0B1124]/60 hover:bg-[#0F1730] border border-slate-800 rounded-xl transition-colors"
        >
          <p className="font-semibold text-white mb-1">Explore Developer API</p>
          <p className="text-xs text-slate-400 leading-relaxed">
            Read live endpoint docs, test requests directly, or export the OpenAPI 3.1 schema.
          </p>
        </button>
        <button
          type="button"
          onClick={() => onNavigate(isAdmin ? 'admin' : 'deploy')}
          className="text-left p-5 bg-[#0B1124]/60 hover:bg-[#0F1730] border border-slate-800 rounded-xl transition-colors"
        >
          <p className="font-semibold text-white mb-1">
            {isAdmin ? 'Open Admin Console' : 'Setup & deployment guide'}
          </p>
          <p className="text-xs text-slate-400 leading-relaxed">
            {isAdmin
              ? 'Manage experimental namespaces, users, registered names, and audit logs.'
              : 'Review architecture, environment variables, security rules, and hosting steps.'}
          </p>
        </button>
      </section>
    </div>
  );
}
