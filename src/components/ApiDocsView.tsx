import { useState } from 'react';
import { Copy, Download, Play } from 'lucide-react';
import { fetchOpenApiSpec, lookupLiveDns } from '../services/dnsApi';

interface EndpointDoc {
  method: 'GET' | 'POST';
  path: string;
  title: string;
  description: string;
  curl: string;
  sampleResponse: string;
}

const ENDPOINTS: EndpointDoc[] = [
  {
    method: 'GET',
    path: '/api/health',
    title: 'Health & resolver status',
    description: 'Returns server health and configured RDAP upstream base URL.',
    curl: 'curl -s "$APP_URL/api/health"',
    sampleResponse: `{
  "status": "ok",
  "service": "trevora-dns-api",
  "rdapSource": "https://rdap.org",
  "timestamp": "2026-12-19T12:00:00.000Z"
}`,
  },
  {
    method: 'GET',
    path: '/api/dns/lookup?name=example.com&type=ALL',
    title: 'Live public DNS lookup',
    description:
      'Queries real public DNS records (A, AAAA, CNAME, MX, TXT, NS) via the backend Node.js resolver.',
    curl: 'curl -s "$APP_URL/api/dns/lookup?name=example.com&type=ALL"',
    sampleResponse: `{
  "query": "example.com",
  "scope": "public-internet-dns",
  "type": "ALL",
  "durationMs": 28,
  "records": { "A": ["..."], "AAAA": ["..."], "CNAME": [], "MX": [], "TXT": [], "NS": ["..."] }
}`,
  },
  {
    method: 'GET',
    path: '/api/domains/check?domain=example.com',
    title: 'Public RDAP & DNS domain check',
    description:
      'Checks global domain registration state via RDAP alongside live DNS resolution. Flags inconclusive responses honestly rather than guessing.',
    curl: 'curl -s "$APP_URL/api/domains/check?domain=example.com"',
    sampleResponse: `{
  "domain": "example.com",
  "scope": "public-internet-dns",
  "rdapStatus": "registered",
  "registrar": "...",
  "dnsResolves": true
}`,
  },
  {
    method: 'POST',
    path: '/api/dns/verify',
    title: 'Verify DNS records against live DNS',
    description:
      'Accepts up to 50 A, AAAA, CNAME, MX, or TXT record expectations and compares each against live public DNS answers.',
    curl: `curl -s -X POST "$APP_URL/api/dns/verify" \\
  -H "Content-Type: application/json" \\
  -d '{"fqdn":"example.com","records":[{"id":"r1","type":"A","name":"@","value":"93.184.216.34"}]}'`,
    sampleResponse: `{
  "fqdn": "example.com",
  "scope": "public-internet-dns",
  "overallStatus": "verified",
  "results": [{ "id": "r1", "status": "matched", "observed": ["93.184.216.34"] }]
}`,
  },
];

export function ApiDocsView() {
  const [tryDomain, setTryDomain] = useState('example.com');
  const [running, setRunning] = useState(false);
  const [liveOutput, setLiveOutput] = useState<string>('');
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  const handleRunLive = async () => {
    setRunning(true);
    try {
      const result = await lookupLiveDns(tryDomain.trim() || 'example.com', 'ALL');
      setLiveOutput(JSON.stringify(result, null, 2));
    } catch (err) {
      setLiveOutput(
        JSON.stringify({ error: err instanceof Error ? err.message : 'Request failed' }, null, 2),
      );
    } finally {
      setRunning(false);
    }
  };

  const handleCopy = async (key: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedPath(key);
    setTimeout(() => setCopiedPath(null), 1500);
  };

  const handleDownloadOpenApi = async () => {
    const spec = await fetchOpenApiSpec();
    const blob = new Blob([JSON.stringify(spec, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'trevora-dns-openapi.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-display font-bold text-white tracking-tight">
            Developer API documentation
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            Same-origin REST endpoints for real public DNS &amp; RDAP inspection. No API keys are
            exposed in client bundles.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleDownloadOpenApi()}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#2F6BFF] hover:bg-[#4F85FF] rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Download OpenAPI 3.1</span>
        </button>
      </div>

      {/* Interactive Live Tester */}
      <section className="bg-[#0B1124] border border-slate-800 rounded-xl p-6 space-y-4">
        <div>
          <p className="text-xs font-medium text-[#4F85FF] mb-1">Interactive console</p>
          <h3 className="text-lg font-display font-semibold text-white">
            Test GET /api/dns/lookup live
          </h3>
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={tryDomain}
            onChange={(e) => setTryDomain(e.target.value)}
            placeholder="example.com"
            className="flex-1 h-11 px-3.5 text-sm font-mono bg-[#060A17] border border-slate-700/70 rounded-lg text-white placeholder-slate-500 focus:border-[#4F85FF] focus:outline-none"
          />
          <button
            type="button"
            disabled={running}
            onClick={() => void handleRunLive()}
            className="h-11 px-5 text-sm font-semibold text-white bg-[#2F6BFF] hover:bg-[#4F85FF] rounded-lg transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <Play className="w-4 h-4" />
            <span>{running ? 'Running...' : 'Send request'}</span>
          </button>
        </div>
        {liveOutput && (
          <pre className="p-4 text-xs font-mono text-slate-200 bg-[#060A17] border border-slate-800 rounded-lg overflow-x-auto max-h-96 leading-relaxed">
            {liveOutput}
          </pre>
        )}
      </section>

      {/* Endpoint List */}
      <div className="space-y-5">
        {ENDPOINTS.map((ep) => (
          <article
            key={ep.path}
            className="bg-[#0B1124] border border-slate-800 rounded-xl p-6 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={`font-mono text-xs font-semibold shrink-0 ${
                    ep.method === 'POST' ? 'text-[#9980FF]' : 'text-[#4F85FF]'
                  }`}
                >
                  {ep.method}
                </span>
                <code className="text-sm font-mono text-white truncate">{ep.path}</code>
              </div>
              <button
                type="button"
                onClick={() => void handleCopy(ep.path, ep.curl)}
                className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white whitespace-nowrap shrink-0"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{copiedPath === ep.path ? 'Copied cURL' : 'Copy cURL'}</span>
              </button>
            </div>
            <p className="text-sm text-slate-300">{ep.description}</p>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div>
                <p className="text-[11px] font-medium text-slate-400 mb-1.5">Example request</p>
                <pre className="p-3.5 text-xs font-mono text-slate-200 bg-[#060A17] border border-slate-800 rounded-lg overflow-x-auto">
                  {ep.curl}
                </pre>
              </div>
              <div>
                <p className="text-[11px] font-medium text-slate-400 mb-1.5">Example response</p>
                <pre className="p-3.5 text-xs font-mono text-slate-300 bg-[#060A17] border border-slate-800 rounded-lg overflow-x-auto">
                  {ep.sampleResponse}
                </pre>
              </div>
            </div>
          </article>
        ))}
      </div>

      {/* Experimental Name Network Data Access Note */}
      <section className="bg-[#0B1124] border border-slate-800 rounded-xl p-6 space-y-2">
        <p className="text-xs font-medium text-[#9980FF]">Experimental Name Network access</p>
        <h3 className="text-base font-display font-semibold text-white">
          Firestore-backed custom namespace registry
        </h3>
        <p className="text-sm text-slate-300 leading-relaxed">
          TREVORA Name Network entries live in Firestore collection{' '}
          <code className="font-mono text-xs text-slate-100">/expNames/{'{label__tld}'}</code> with
          records in the subcollection{' '}
          <code className="font-mono text-xs text-slate-100">/records/{'{recordId}'}</code>. Public
          lookup of a single document ID checks existence without leaking owner lists, while list
          and write operations require verified Firebase Authentication and owner or admin roles.
        </p>
      </section>
    </div>
  );
}
