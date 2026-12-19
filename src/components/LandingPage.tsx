import { useState, type FormEvent } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import { BrandMark } from './BrandMark';

export type AppRoute =
  | 'landing'
  | 'overview'
  | 'search'
  | 'domains'
  | 'network'
  | 'api'
  | 'deploy'
  | 'account'
  | 'admin';

interface LandingPageProps {
  isAuthenticated: boolean;
  onNavigate: (route: AppRoute, initialQuery?: string) => void;
}

const HERO_IMG = '/src/assets/images/hero_network_topology_1797692586916.jpg';
const DOMAINS_IMG = '/src/assets/images/trevora_domains_visual_1797692590921.jpg';
const NETWORK_IMG = '/src/assets/images/trevora_name_network_visual_1797692589177.jpg';

export function LandingPage({ isAuthenticated, onNavigate }: LandingPageProps) {
  const [quickQuery, setQuickQuery] = useState('');

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    onNavigate('search', quickQuery.trim() || 'example.com');
  };

  return (
    <div className="min-h-screen bg-[#060A17] text-[#E6ECFF] flex flex-col">
      {/* Top Bar Contract: exactly 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-40 bg-[#060A17]/90 backdrop-blur-md border-b border-slate-800/80">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="flex items-center gap-2.5 text-base font-display font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            <BrandMark size={24} />
            <span>TREVORA DNS</span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
            <a
              href="#products"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Domains
            </a>
            <a
              href="#network"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Name Network
            </a>
            <button
              type="button"
              onClick={() => onNavigate('api')}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              API Docs
            </button>
            <button
              type="button"
              onClick={() => onNavigate('deploy')}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Deployment
            </button>
          </nav>

          <button
            type="button"
            onClick={() => onNavigate(isAuthenticated ? 'overview' : 'search')}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#2F6BFF] hover:bg-[#4F85FF] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            {isAuthenticated ? 'Open Console' : 'Launch Console'}
          </button>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Split */}
        <section className="max-w-7xl mx-auto px-5 sm:px-8 pt-12 pb-16 lg:pt-20 lg:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-xs font-medium text-slate-400 tracking-wide mb-5">
                TREVORA AI · Naming &amp; DNS Infrastructure
              </p>

              <h1
                className="font-display font-bold tracking-tight text-white leading-[1.08] mb-6"
                style={{ fontSize: 'clamp(2.25rem, 4.1vw, 3.65rem)' }}
              >
                Public DNS control paired with an experimental name network.
              </h1>

              <p className="text-base text-slate-300 leading-relaxed max-w-xl mb-8">
                Inspect live global DNS and RDAP records for public domains, edit A, AAAA, CNAME,
                MX, and TXT zones, and register isolated experimental names inside the TREVORA
                database without claiming global ICANN ownership.
              </p>

              {/* Functional Quick Search Bar */}
              <form
                onSubmit={handleSearchSubmit}
                className="flex flex-col sm:flex-row gap-2.5 max-w-xl mb-6"
              >
                <div className="relative flex-1">
                  <Search
                    className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={quickQuery}
                    onChange={(e) => setQuickQuery(e.target.value)}
                    placeholder="example.com or studio.trevora"
                    aria-label="Search public domain or experimental name"
                    className="w-full h-12 pl-10 pr-4 text-sm font-mono bg-[#0B1124] border border-slate-700/70 rounded-lg text-white placeholder-slate-500 focus:border-[#4F85FF] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="h-12 px-6 text-sm font-semibold text-white bg-[#2F6BFF] hover:bg-[#4F85FF] rounded-lg transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
                >
                  <span>Inspect name</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
                <span>Live RDAP &amp; DNS resolver</span>
                <span aria-hidden="true">·</span>
                <span>Experimental namespaces: .trevora, .tvr, .netlab, .localmesh</span>
              </div>
            </div>

            <div className="lg:col-span-6 relative min-h-[280px] lg:min-h-[440px] rounded-xl overflow-hidden border border-slate-800/80 bg-gradient-to-br from-[#0B1124] via-[#0F1730] to-[#1A1640]">
              <img
                src={HERO_IMG}
                alt="Smoked glass prisms and brushed dark aluminum planes refracting subtle electric blue and violet light"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-center"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#060A17]/85 via-[#060A17]/20 to-transparent" />
              <div className="absolute bottom-6 left-6 right-6 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2 text-xs">
                <div>
                  <p className="font-medium text-white">Dual-scope resolution model</p>
                  <p className="text-slate-300 mt-0.5">
                    Every lookup explicitly labels whether data came from public DNS or the local
                    TREVORA database.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* 4-column factual capability strip below hero */}
          <div className="mt-14 pt-8 border-t border-slate-800/80 grid grid-cols-2 lg:grid-cols-4 gap-8">
            <div>
              <p className="font-mono text-2xl font-semibold text-white tabular-nums">5</p>
              <p className="text-sm text-slate-400 mt-1">Record types (A, AAAA, CNAME, MX, TXT)</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-white tabular-nums">4</p>
              <p className="text-sm text-slate-400 mt-1">Default experimental suffixes</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-white tabular-nums">RDAP</p>
              <p className="text-sm text-slate-400 mt-1">Live public registration inspection</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-white tabular-nums">RBAC</p>
              <p className="text-sm text-slate-400 mt-1">Verified user &amp; admin database rules</p>
            </div>
          </div>
        </section>

        {/* Two Products Showcase */}
        <section id="products" className="border-t border-slate-800/80 bg-[#0B1124]/40">
          <div className="max-w-7xl mx-auto px-5 sm:px-8 py-20">
            <div className="max-w-2xl mb-14">
              <p className="text-xs font-medium text-[#4F85FF] mb-3">Platform architecture</p>
              <h2 className="text-3xl sm:text-4xl font-display font-bold tracking-tight text-white mb-4">
                Two naming systems, clearly separated by design.
              </h2>
              <p className="text-base text-slate-300 leading-relaxed">
                Public internet domains obey global ICANN registries and authoritative DNS servers.
                Experimental names live solely inside TREVORA&apos;s own database for prototyping,
                labs, and custom resolution experiments.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              {/* Product 01: TREVORA Domains */}
              <article className="flex flex-col bg-[#0B1124] border border-slate-800 rounded-xl overflow-hidden">
                <div className="aspect-[4/3] w-full overflow-hidden bg-gradient-to-br from-[#0F1730] to-[#0B1124] relative">
                  <img
                    src={DOMAINS_IMG}
                    alt="Matte dark navy anodized aluminum server rack louvers and optical patch ports"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0B1124] via-transparent to-transparent" />
                </div>
                <div className="p-8 flex flex-col flex-1">
                  <p className="text-xs font-medium text-[#4F85FF] mb-2">
                    01. Public internet DNS
                  </p>
                  <h3 className="text-2xl font-display font-semibold text-white mb-3">
                    TREVORA Domains
                  </h3>
                  <p className="text-sm text-slate-300 leading-relaxed mb-6">
                    Run authentic server-side RDAP checks and live DNS queries via Node.js system
                    resolvers. Track domains you already own, edit zone blueprints, export BIND
                    files, and verify whether records actually match the public internet.
                  </p>
                  <div className="mt-auto pt-4 border-t border-slate-800/80 flex items-center justify-between gap-4">
                    <span className="text-xs text-slate-400">
                      Never claims global purchase without a registrar
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigate('domains')}
                      className="text-sm font-semibold text-[#4F85FF] hover:text-white transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <span>Manage zones</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </article>

              {/* Product 02: TREVORA Name Network */}
              <article
                id="network"
                className="flex flex-col bg-[#0B1124] border border-slate-800 rounded-xl overflow-hidden"
              >
                <div className="aspect-[4/3] w-full overflow-hidden bg-gradient-to-br from-[#161333] to-[#0B1124] relative">
                  <img
                    src={NETWORK_IMG}
                    alt="Isometric dark smoked glass network nodes connected by subtle violet optical filaments"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0B1124] via-transparent to-transparent" />
                </div>
                <div className="p-8 flex flex-col flex-1">
                  <p className="text-xs font-medium text-[#9980FF] mb-2">
                    02. Experimental custom database
                  </p>
                  <h3 className="text-2xl font-display font-semibold text-white mb-3">
                    TREVORA Name Network
                  </h3>
                  <p className="text-sm text-slate-300 leading-relaxed mb-6">
                    Claim unique custom names under .trevora, .tvr, .netlab, or .localmesh directly
                    in TREVORA&apos;s Firestore registry with collision protection, owner-only record
                    editors, and admin namespace governance.
                  </p>
                  <div className="mt-auto pt-4 border-t border-slate-800/80 flex items-center justify-between gap-4">
                    <span className="text-xs text-slate-400">
                      Isolated inside TREVORA DB — non-ICANN
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigate('network')}
                      className="text-sm font-semibold text-[#9980FF] hover:text-white transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <span>Open registry</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* Scope Comparison Table */}
        <section className="max-w-7xl mx-auto px-5 sm:px-8 py-20">
          <div className="max-w-2xl mb-10">
            <h2 className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-white mb-3">
              Clear boundaries between global and experimental names
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Every API response, record table, and export file declares its exact scope so
              engineers never mistake a lab record for a globally delegated domain.
            </p>
          </div>

          <div className="overflow-x-auto border border-slate-800 rounded-xl bg-[#0B1124]/60">
            <table className="w-full text-left border-collapse min-w-[600px]">
              <thead>
                <tr className="border-b border-slate-800 text-xs font-semibold text-slate-400">
                  <th className="py-3.5 px-6 w-1/4">Property</th>
                  <th className="py-3.5 px-6 text-[#4F85FF]">TREVORA Domains (Public)</th>
                  <th className="py-3.5 px-6 text-[#9980FF]">TREVORA Name Network (Experimental)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-sm">
                <tr>
                  <td className="py-4 px-6 font-medium text-white">Authority</td>
                  <td className="py-4 px-6 text-slate-300">ICANN &amp; public TLD registries</td>
                  <td className="py-4 px-6 text-slate-300">TREVORA Firestore database only</td>
                </tr>
                <tr>
                  <td className="py-4 px-6 font-medium text-white">Browser resolution</td>
                  <td className="py-4 px-6 text-slate-300">Resolves globally on any device</td>
                  <td className="py-4 px-6 text-slate-300">
                    Internal inspector / custom client only
                  </td>
                </tr>
                <tr>
                  <td className="py-4 px-6 font-medium text-white">Availability check</td>
                  <td className="py-4 px-6 text-slate-300">
                    Live RDAP lookup + DNS check (flags inconclusive)
                  </td>
                  <td className="py-4 px-6 text-slate-300">
                    Atomic Firestore transaction check on exact doc ID
                  </td>
                </tr>
                <tr>
                  <td className="py-4 px-6 font-medium text-white">Record management</td>
                  <td className="py-4 px-6 text-slate-300">
                    Blueprint editor + live public DNS verification + BIND export
                  </td>
                  <td className="py-4 px-6 text-slate-300">
                    Live A, AAAA, CNAME, MX, TXT CRUD + JSON resolver output
                  </td>
                </tr>
                <tr>
                  <td className="py-4 px-6 font-medium text-white">Cost / External APIs</td>
                  <td className="py-4 px-6 text-slate-300">No paid API keys required</td>
                  <td className="py-4 px-6 text-slate-300">Runs directly on Firebase free tier</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* Closing Action Band */}
        <section className="border-t border-slate-800/80 bg-[#0B1124]/60">
          <div className="max-w-7xl mx-auto px-5 sm:px-8 py-16 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
            <div className="max-w-xl">
              <h2 className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-white mb-3">
                Ready to inspect live DNS or register a lab namespace?
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                Sign in with Google to save public zone blueprints, claim unique experimental names,
                and review operational audit logs in the admin console.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('search')}
                className="px-6 py-3 text-sm font-semibold text-white bg-[#2F6BFF] hover:bg-[#4F85FF] rounded-lg transition-colors whitespace-nowrap"
              >
                Open domain search
              </button>
              <button
                type="button"
                onClick={() => onNavigate('api')}
                className="px-6 py-3 text-sm font-semibold text-slate-200 hover:text-white border border-slate-700 hover:border-slate-500 rounded-lg transition-colors whitespace-nowrap"
              >
                Read API docs
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-800/80 bg-[#060A17]">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 py-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 text-xs text-slate-400">
          <p>© {new Date().getFullYear()} TREVORA AI · TREVORA DNS</p>
          <div className="flex flex-wrap items-center gap-5">
            <button type="button" onClick={() => onNavigate('search')} className="hover:text-white">
              Search
            </button>
            <button type="button" onClick={() => onNavigate('domains')} className="hover:text-white">
              Domains
            </button>
            <button type="button" onClick={() => onNavigate('network')} className="hover:text-white">
              Name Network
            </button>
            <button type="button" onClick={() => onNavigate('api')} className="hover:text-white">
              API Docs
            </button>
            <button type="button" onClick={() => onNavigate('deploy')} className="hover:text-white">
              Setup &amp; Deploy
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
