import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, Globe, Network, Search } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { getReadableErrorMessage } from '../lib/firestoreError';
import { isValidExpLabel, isValidPublicDomain, normalizeDomain } from '../lib/validation';
import { checkPublicDomain, lookupLiveDns } from '../services/dnsApi';
import {
  addPublicDomain,
  checkExpNameAvailability,
  listNamespaces,
  registerExpName,
} from '../services/firestoreService';
import type {
  ExperimentalName,
  ExperimentalNamespace,
  LiveDnsLookupResponse,
  PublicDomainCheckResponse,
} from '../types/dns';
import type { AppRoute } from './LandingPage';

interface DomainSearchViewProps {
  initialQuery?: string;
  onNavigate: (route: AppRoute) => void;
}

type SearchMode = 'public' | 'experimental';

export function DomainSearchView({ initialQuery, onNavigate }: DomainSearchViewProps) {
  const { firebaseUser, profile, signInWithGoogle } = useAuth();
  const [mode, setMode] = useState<SearchMode>('public');
  const [input, setInput] = useState(initialQuery || '');
  const [namespaces, setNamespaces] = useState<ExperimentalNamespace[]>([]);
  const [selectedTld, setSelectedTld] = useState('trevora');
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  // Public results
  const [rdapResult, setRdapResult] = useState<PublicDomainCheckResponse | null>(null);
  const [dnsResult, setDnsResult] = useState<LiveDnsLookupResponse | null>(null);

  // Experimental results
  const [expChecked, setExpChecked] = useState<
    Array<{ tld: string; fqdn: string; exists: boolean; record: ExperimentalName | null }>
  >([]);
  const [claimingFqdn, setClaimingFqdn] = useState<string | null>(null);
  const [trackingPublic, setTrackingPublic] = useState(false);

  useEffect(() => {
    let active = true;
    listNamespaces()
      .then((list) => {
        if (!active) return;
        const enabled = list.filter((n) => n.enabled);
        setNamespaces(enabled);
        if (enabled.length > 0 && !enabled.some((n) => n.tld === selectedTld)) {
          setSelectedTld(enabled[0].tld);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [selectedTld]);

  const runPublicSearch = async (rawDomain: string) => {
    const clean = normalizeDomain(rawDomain);
    if (!isValidPublicDomain(clean)) {
      setError('Enter a valid public domain name including its extension (e.g., example.com).');
      return;
    }
    setSearching(true);
    setError(null);
    setActionMessage(null);
    setRdapResult(null);
    setDnsResult(null);
    try {
      const [rdap, dns] = await Promise.all([
        checkPublicDomain(clean),
        lookupLiveDns(clean, 'ALL'),
      ]);
      setRdapResult(rdap);
      setDnsResult(dns);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Live domain inspection failed.');
    } finally {
      setSearching(false);
    }
  };

  const runExperimentalSearch = async (rawInput: string) => {
    const clean = normalizeDomain(rawInput);
    const parts = clean.split('.');
    const label = parts[0] || '';
    if (!isValidExpLabel(label)) {
      setError('Enter a valid experimental label (2–48 lowercase letters, digits, or hyphens).');
      return;
    }

    setSearching(true);
    setError(null);
    setActionMessage(null);
    setExpChecked([]);
    try {
      const tlds = namespaces.length > 0 ? namespaces.map((n) => n.tld) : ['trevora', 'tvr', 'netlab', 'localmesh'];
      const results = await Promise.all(
        tlds.map(async (tld) => {
          const check = await checkExpNameAvailability(label, tld);
          return { tld, fqdn: `${label}.${tld}`, exists: check.exists, record: check.record };
        }),
      );
      setExpChecked(results);
    } catch (err) {
      setError(getReadableErrorMessage(err));
    } finally {
      setSearching(false);
    }
  };

  // Auto-run if navigated from landing quick search
  useEffect(() => {
    if (!initialQuery) return;
    const clean = normalizeDomain(initialQuery);
    setInput(clean);
    const ext = clean.split('.').pop() || '';
    if (['trevora', 'tvr', 'netlab', 'localmesh'].includes(ext)) {
      setMode('experimental');
      setSelectedTld(ext);
      void runExperimentalSearch(clean);
    } else if (isValidPublicDomain(clean)) {
      setMode('public');
      void runPublicSearch(clean);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuery]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = normalizeDomain(input);
    const ext = clean.includes('.') ? clean.split('.').pop() || '' : '';
    const isExpSuffix = namespaces.some((n) => n.tld === ext) || ['trevora', 'tvr', 'netlab', 'localmesh'].includes(ext);

    if (mode === 'public' && isExpSuffix) {
      setMode('experimental');
      void runExperimentalSearch(clean);
      return;
    }
    if (mode === 'public') {
      void runPublicSearch(clean);
    } else {
      void runExperimentalSearch(clean);
    }
  };

  const handleClaimExpName = async (label: string, tld: string) => {
    if (!firebaseUser) {
      await signInWithGoogle();
      return;
    }
    const fqdn = `${label}.${tld}`;
    setClaimingFqdn(fqdn);
    setError(null);
    setActionMessage(null);
    try {
      await registerExpName({
        label,
        tld,
        description: 'Registered via TREVORA DNS search dashboard.',
        ownerId: firebaseUser.uid,
        ownerDisplay: profile?.displayName || firebaseUser.displayName || 'Member',
      });
      setExpChecked((prev) =>
        prev.map((item) => (item.fqdn === fqdn ? { ...item, exists: true } : item)),
      );
      setActionMessage(`${fqdn} registered inside TREVORA Name Network database (not ICANN).`);
    } catch (err) {
      setError(getReadableErrorMessage(err));
    } finally {
      setClaimingFqdn(null);
    }
  };

  const handleTrackPublicDomain = async (domain: string) => {
    if (!firebaseUser) {
      await signInWithGoogle();
      return;
    }
    setTrackingPublic(true);
    setError(null);
    setActionMessage(null);
    try {
      await addPublicDomain({
        fqdn: domain,
        registrarNote: rdapResult?.registrar || '',
        ownerId: firebaseUser.uid,
        ownerLabel: profile?.displayName || firebaseUser.displayName || 'Member',
      });
      setActionMessage(`Added ${domain} to your tracked public domain blueprints.`);
    } catch (err) {
      setError(getReadableErrorMessage(err));
    } finally {
      setTrackingPublic(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-display font-bold text-white tracking-tight">
            Search &amp; live resolver
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            Switch between global public internet lookups and the isolated TREVORA Name Network.
          </p>
        </div>

        {/* Interactive Mode Switcher */}
        <div className="inline-flex items-center p-1 bg-[#0B1124] border border-slate-800 rounded-lg shrink-0">
          <button
            type="button"
            onClick={() => {
              setMode('public');
              setError(null);
              setActionMessage(null);
            }}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              mode === 'public' ? 'bg-[#2F6BFF] text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>Public DNS</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('experimental');
              setError(null);
              setActionMessage(null);
            }}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              mode === 'experimental'
                ? 'bg-[#7C5CFF] text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Network className="w-3.5 h-3.5" />
            <span>Name Network</span>
          </button>
        </div>
      </div>

      {/* Search Bar */}
      <form onSubmit={handleSubmit} className="bg-[#0B1124] border border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                mode === 'public' ? 'example.com, cloudflare.com, openai.com' : 'studio, api-lab, alpha'
              }
              className="w-full h-12 pl-10 pr-4 text-sm font-mono bg-[#060A17] border border-slate-700/70 rounded-lg text-white placeholder-slate-500 focus:border-[#4F85FF] focus:outline-none"
              required
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className={`h-12 px-6 text-sm font-semibold text-white rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 ${
              mode === 'public'
                ? 'bg-[#2F6BFF] hover:bg-[#4F85FF]'
                : 'bg-[#7C5CFF] hover:bg-[#9980FF]'
            }`}
          >
            {searching ? 'Checking...' : mode === 'public' ? 'Run live lookup' : 'Check registry'}
          </button>
        </div>

        <p className="text-xs text-slate-400">
          {mode === 'public'
            ? 'Scope: Public internet DNS & RDAP (live server query, never mocked).'
            : 'Scope: Experimental TREVORA database only. Names registered here are NOT globally registered ICANN domains.'}
        </p>

        {error && (
          <div className="px-4 py-2.5 text-xs text-rose-300 bg-rose-950/50 border border-rose-500/30 rounded-lg">
            {error}
          </div>
        )}
        {actionMessage && (
          <div className="px-4 py-2.5 text-xs text-emerald-300 bg-emerald-950/40 border border-emerald-500/30 rounded-lg flex items-center justify-between gap-4">
            <span>{actionMessage}</span>
            <button
              type="button"
              onClick={() => onNavigate(mode === 'public' ? 'domains' : 'network')}
              className="text-white underline whitespace-nowrap shrink-0 inline-flex items-center gap-1"
            >
              <span>Open</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        )}
      </form>

      {/* Public Results */}
      {mode === 'public' && rdapResult && (
        <div className="space-y-6">
          <div className="bg-[#0B1124] border border-slate-800 rounded-xl p-6">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-slate-800">
              <div>
                <p className="text-xs font-medium text-[#4F85FF] mb-1">
                  Public internet RDAP inspection
                </p>
                <h3 className="text-2xl font-mono font-semibold text-white">{rdapResult.domain}</h3>
                <p className="text-xs text-slate-400 mt-1 tabular-nums">
                  {rdapResult.rdapStatus === 'registered'
                    ? 'Registered (confirmed via RDAP)'
                    : rdapResult.rdapStatus === 'not_found_in_rdap'
                      ? 'Not found in RDAP (verify with registrar)'
                      : 'Inconclusive lookup'}
                  <span aria-hidden="true"> · </span>
                  <span>{rdapResult.durationMs} ms</span>
                  <span aria-hidden="true"> · </span>
                  <span>{rdapResult.rdapSource}</span>
                </p>
              </div>
              <button
                type="button"
                disabled={trackingPublic}
                onClick={() => void handleTrackPublicDomain(rdapResult.domain)}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#2F6BFF] hover:bg-[#4F85FF] rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                {trackingPublic ? 'Adding...' : 'Track DNS blueprint'}
              </button>
            </div>

            <p className="text-sm text-slate-300 mt-4 leading-relaxed">{rdapResult.rdapNote}</p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-6 pt-5 border-t border-slate-800/70 text-xs">
              <div>
                <p className="text-slate-400 mb-1">Registrar</p>
                <p className="text-white font-medium">{rdapResult.registrar || 'Not disclosed'}</p>
              </div>
              <div>
                <p className="text-slate-400 mb-1">DNS resolves globally</p>
                <p className="text-white font-medium">
                  {rdapResult.dnsResolves ? 'Yes (live DNS records found)' : 'No live A/AAAA/NS/MX found'}
                </p>
              </div>
              <div>
                <p className="text-slate-400 mb-1">Nameservers</p>
                <p className="text-white font-mono break-all">
                  {rdapResult.nameservers.length > 0
                    ? rdapResult.nameservers.slice(0, 4).join(', ')
                    : 'None returned'}
                </p>
              </div>
            </div>

            {rdapResult.events.length > 0 && (
              <div className="mt-6 pt-5 border-t border-slate-800/70">
                <p className="text-xs text-slate-400 mb-3">RDAP lifecycle events</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                  {rdapResult.events.map((ev, idx) => (
                    <div key={`${ev.action}-${idx}`} className="bg-[#060A17] border border-slate-800 rounded-lg px-3.5 py-2.5">
                      <p className="text-slate-400 capitalize">{ev.action}</p>
                      <p className="font-mono text-white mt-0.5 tabular-nums">
                        {new Date(ev.date).toISOString().slice(0, 10)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {dnsResult && (
            <div className="bg-[#0B1124] border border-slate-800 rounded-xl p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
                <h3 className="text-lg font-display font-semibold text-white">Live DNS records</h3>
                <p className="text-xs font-mono text-slate-400 tabular-nums">
                  {dnsResult.resolver} · {dnsResult.durationMs} ms
                </p>
              </div>

              <div className="divide-y divide-slate-800/80 text-sm">
                {(
                  [
                    ['A', dnsResult.records.A],
                    ['AAAA', dnsResult.records.AAAA],
                    ['CNAME', dnsResult.records.CNAME],
                    [
                      'MX',
                      dnsResult.records.MX.map((m) => `${m.priority} ${m.exchange}`),
                    ],
                    ['TXT', dnsResult.records.TXT],
                    ['NS', dnsResult.records.NS],
                  ] as Array<[string, string[]]>
                ).map(([type, values]) => (
                  <div key={type} className="py-3.5 grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <span className="sm:col-span-2 font-mono text-xs font-semibold text-[#4F85FF]">
                      {type}
                    </span>
                    <div className="sm:col-span-10 font-mono text-xs space-y-1">
                      {values.length > 0 ? (
                        values.map((v, i) => (
                          <p key={i} className="text-slate-200 break-all">
                            {v}
                          </p>
                        ))
                      ) : (
                        <p className="text-slate-500">
                          {dnsResult.errors[type] ? `No record (${dnsResult.errors[type]})` : 'No record returned'}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Experimental Results */}
      {mode === 'experimental' && expChecked.length > 0 && (
        <div className="bg-[#0B1124] border border-slate-800 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-display font-semibold text-white">
                TREVORA Name Network availability
              </h3>
              <p className="text-xs text-slate-400">
                Checked directly against TREVORA&apos;s internal Firestore database (not global ICANN).
              </p>
            </div>
          </div>

          <ul className="divide-y divide-slate-800/80">
            {expChecked.map((item) => {
              const label = item.fqdn.slice(0, -(item.tld.length + 1));
              return (
                <li
                  key={item.fqdn}
                  className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#0F1730]/50 transition-colors"
                >
                  <div>
                    <p className="font-mono text-base font-medium text-white">{item.fqdn}</p>
                    <p className="text-xs mt-0.5 text-slate-400">
                      {item.exists ? (
                        <span className="text-amber-400">
                          Registered in TREVORA DB
                          {item.record?.ownerDisplay ? ` · Owner: ${item.record.ownerDisplay}` : ''}
                        </span>
                      ) : (
                        <span className="text-emerald-400">Available inside TREVORA DB</span>
                      )}
                      <span aria-hidden="true"> · </span>
                      <span>Experimental (non-ICANN)</span>
                    </p>
                  </div>

                  {!item.exists ? (
                    <button
                      type="button"
                      disabled={claimingFqdn === item.fqdn}
                      onClick={() => void handleClaimExpName(label, item.tld)}
                      className="px-4 py-2 text-xs font-semibold text-white bg-[#7C5CFF] hover:bg-[#9980FF] rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
                    >
                      {claimingFqdn === item.fqdn ? 'Claiming...' : 'Register in TREVORA'}
                    </button>
                  ) : (
                    <span className="text-xs text-slate-500 whitespace-nowrap shrink-0">Taken</span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
