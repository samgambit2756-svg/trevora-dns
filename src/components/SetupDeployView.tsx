import { FIREBASE_PROJECT_ID, FIRESTORE_DATABASE_ID } from '../lib/firebase';

export function SetupDeployView() {
  return (
    <div className="space-y-8 max-w-4xl">
      <div>
        <h2 className="text-2xl font-display font-bold text-white tracking-tight">
          Setup &amp; deployment guide
        </h2>
        <p className="text-sm text-slate-400 mt-1">
          Browser-first development and production deployment steps for TREVORA DNS. No Termux or
          paid third-party DNS APIs required.
        </p>
      </div>

      <section className="bg-[#0B1124] border border-slate-800 rounded-xl p-6 space-y-4">
        <h3 className="text-lg font-display font-semibold text-white">01. Runtime architecture</h3>
        <ul className="space-y-2.5 text-sm text-slate-300 leading-relaxed">
          <li>
            <span className="text-white font-medium">Frontend:</span> React 19 + TypeScript +
            Tailwind CSS v4 built with Vite.
          </li>
          <li>
            <span className="text-white font-medium">Backend API:</span> Express server (
            <code className="font-mono text-xs text-slate-100">server.ts</code>) performing real
            public DNS queries via Node.js{' '}
            <code className="font-mono text-xs text-slate-100">node:dns/promises</code> and RDAP
            lookups against{' '}
            <code className="font-mono text-xs text-slate-100">https://rdap.org</code>.
          </li>
          <li>
            <span className="text-white font-medium">Database &amp; Auth:</span> Firebase Firestore
            database{' '}
            <code className="font-mono text-xs text-slate-100">{FIRESTORE_DATABASE_ID}</code> in
            project{' '}
            <code className="font-mono text-xs text-slate-100">{FIREBASE_PROJECT_ID}</code> with
            Google Sign-In and enforced <code className="font-mono text-xs text-slate-100">firestore.rules</code>.
          </li>
        </ul>
      </section>

      <section className="bg-[#0B1124] border border-slate-800 rounded-xl p-6 space-y-4">
        <h3 className="text-lg font-display font-semibold text-white">02. Local &amp; cloud commands</h3>
        <pre className="p-4 text-xs font-mono text-slate-200 bg-[#060A17] border border-slate-800 rounded-lg overflow-x-auto leading-relaxed">
{`# Install dependencies
npm install

# Run full-stack Express + Vite development server on port 3000
npm run dev

# Validate TypeScript and Firestore security rules
npm run lint
npx eslint firestore.rules

# Build frontend + bundled Node.js API server
npm run build

# Start production server
npm start`}
        </pre>
      </section>

      <section className="bg-[#0B1124] border border-slate-800 rounded-xl p-6 space-y-4">
        <h3 className="text-lg font-display font-semibold text-white">03. Environment variables</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm min-w-[480px]">
            <thead>
              <tr className="border-b border-slate-800 text-xs text-slate-400">
                <th className="py-2.5 pr-4">Variable</th>
                <th className="py-2.5 pr-4">Required</th>
                <th className="py-2.5">Purpose</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-xs">
              <tr>
                <td className="py-3 pr-4 font-mono text-white">PORT</td>
                <td className="py-3 pr-4 text-slate-400">No (3000)</td>
                <td className="py-3 text-slate-300">HTTP listener port for Express server.</td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-mono text-white">RDAP_BASE_URL</td>
                <td className="py-3 pr-4 text-slate-400">No</td>
                <td className="py-3 text-slate-300">
                  Optional HTTPS RDAP resolver override (defaults to https://rdap.org).
                </td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-mono text-white">APP_URL</td>
                <td className="py-3 pr-4 text-slate-400">Runtime</td>
                <td className="py-3 text-slate-300">
                  Public hosting URL injected automatically by Cloud Run / AI Studio.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="text-xs text-slate-400">
          Keep private server credentials out of client-side <code className="font-mono">VITE_</code>{' '}
          variables. Public Firebase web configuration lives in{' '}
          <code className="font-mono">firebase-applet-config.json</code> and is protected by
          Firestore Security Rules.
        </p>
      </section>

      <section className="bg-[#0B1124] border border-slate-800 rounded-xl p-6 space-y-3">
        <h3 className="text-lg font-display font-semibold text-white">
          04. Enabling public DNS delegation (future step)
        </h3>
        <p className="text-sm text-slate-300 leading-relaxed">
          To serve real internet DNS traffic directly from TREVORA DNS later, pair exported zone
          files with an authoritative DNS engine (such as CoreDNS or PowerDNS) deployed on dedicated
          public IP addresses, register glue records with your domain registrar, and delegate NS
          records to your nameservers.
        </p>
        <p className="text-sm text-slate-300 leading-relaxed">
          Experimental <span className="font-mono text-[#C5B7FF]">.trevora</span>,{' '}
          <span className="font-mono text-[#C5B7FF]">.tvr</span>,{' '}
          <span className="font-mono text-[#C5B7FF]">.netlab</span>, and{' '}
          <span className="font-mono text-[#C5B7FF]">.localmesh</span> names remain isolated in
          TREVORA&apos;s own database unless resolved by a custom client or local DNS proxy.
        </p>
      </section>
    </div>
  );
}
