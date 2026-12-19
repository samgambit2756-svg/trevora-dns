import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import dns from 'node:dns/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import {
  formatRecordFqdn,
  isValidPublicDomain,
  normalizeDomain,
  PATTERNS,
} from './src/lib/validation.ts';
import type {
  DnsRecordType,
  DnsVerifyResponse,
  DnsVerifyResultItem,
  LiveDnsLookupResponse,
  PublicDomainCheckResponse,
  PublicVerificationStatus,
} from './src/types/dns.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const RDAP_BASE = (() => {
  const candidate = (process.env.RDAP_BASE_URL || 'https://rdap.org').trim().replace(/\/+$/, '');
  try {
    const parsed = new URL(candidate);
    if (
      parsed.protocol === 'https:' &&
      parsed.hostname !== 'localhost' &&
      !parsed.hostname.startsWith('127.') &&
      !parsed.hostname.startsWith('10.') &&
      !parsed.hostname.startsWith('192.168.') &&
      !parsed.hostname.startsWith('169.254.') &&
      !/^172\.(1[6-9]|2\d|3[0-1])\./.test(parsed.hostname)
    ) {
      return candidate;
    }
  } catch {
    // Fallback to public IANA-backed RDAP aggregator
  }
  return 'https://rdap.org';
})();

// Lightweight in-memory rate limiter for public API routes
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 90;

function rateLimit(req: Request, res: Response, next: NextFunction): void {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const bucket = rateBuckets.get(ip);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    next();
    return;
  }
  if (bucket.count >= RATE_LIMIT_MAX) {
    res.status(429).json({
      error: 'Too many requests. Please wait a moment and try again.',
    });
    return;
  }
  bucket.count += 1;
  next();
}

// Cleanup stale buckets periodically
setInterval(() => {
  const now = Date.now();
  for (const [key, val] of rateBuckets.entries()) {
    if (now > val.resetAt) rateBuckets.delete(key);
  }
}, 5 * 60_000).unref();

function extractDnsErrorCode(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err && typeof err.code === 'string') {
    return err.code;
  }
  return 'UNKNOWN';
}

function isExpectedNoRecordCode(code: string): boolean {
  return code === 'ENODATA' || code === 'ENOTFOUND' || code === 'SERVFAIL' || code === 'ESERVFAIL';
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Object.assign(new Error('DNS timeout'), { code: 'ETIMEOUT' })), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

async function performLiveDnsLookup(
  fqdn: string,
  requestedType: 'ALL' | 'A' | 'AAAA' | 'CNAME' | 'MX' | 'TXT' | 'NS',
): Promise<LiveDnsLookupResponse> {
  const started = Date.now();
  const records: LiveDnsLookupResponse['records'] = {
    A: [],
    AAAA: [],
    CNAME: [],
    MX: [],
    TXT: [],
    NS: [],
  };
  const errors: Record<string, string> = {};

  const shouldQuery = (t: 'A' | 'AAAA' | 'CNAME' | 'MX' | 'TXT' | 'NS') =>
    requestedType === 'ALL' || requestedType === t;

  const tasks: Promise<void>[] = [];

  if (shouldQuery('A')) {
    tasks.push(
      withTimeout(dns.resolve4(fqdn), 4500)
        .then((res) => {
          records.A = res;
        })
        .catch((err) => {
          const code = extractDnsErrorCode(err);
          if (!isExpectedNoRecordCode(code)) errors.A = code;
          else if (code === 'ENOTFOUND') errors.A = 'ENOTFOUND';
        }),
    );
  }
  if (shouldQuery('AAAA')) {
    tasks.push(
      withTimeout(dns.resolve6(fqdn), 4500)
        .then((res) => {
          records.AAAA = res;
        })
        .catch((err) => {
          const code = extractDnsErrorCode(err);
          if (!isExpectedNoRecordCode(code)) errors.AAAA = code;
        }),
    );
  }
  if (shouldQuery('CNAME')) {
    tasks.push(
      withTimeout(dns.resolveCname(fqdn), 4500)
        .then((res) => {
          records.CNAME = res;
        })
        .catch((err) => {
          const code = extractDnsErrorCode(err);
          if (!isExpectedNoRecordCode(code)) errors.CNAME = code;
        }),
    );
  }
  if (shouldQuery('MX')) {
    tasks.push(
      withTimeout(dns.resolveMx(fqdn), 4500)
        .then((res) => {
          records.MX = res.sort((a, b) => a.priority - b.priority);
        })
        .catch((err) => {
          const code = extractDnsErrorCode(err);
          if (!isExpectedNoRecordCode(code)) errors.MX = code;
        }),
    );
  }
  if (shouldQuery('TXT')) {
    tasks.push(
      withTimeout(dns.resolveTxt(fqdn), 4500)
        .then((res) => {
          records.TXT = res.map((chunks) => chunks.join(''));
        })
        .catch((err) => {
          const code = extractDnsErrorCode(err);
          if (!isExpectedNoRecordCode(code)) errors.TXT = code;
        }),
    );
  }
  if (shouldQuery('NS')) {
    tasks.push(
      withTimeout(dns.resolveNs(fqdn), 4500)
        .then((res) => {
          records.NS = res;
        })
        .catch((err) => {
          const code = extractDnsErrorCode(err);
          if (!isExpectedNoRecordCode(code)) errors.NS = code;
        }),
    );
  }

  await Promise.all(tasks);

  return {
    query: fqdn,
    scope: 'public-internet-dns',
    type: requestedType,
    checkedAt: new Date().toISOString(),
    durationMs: Date.now() - started,
    resolver: `Node.js system resolver (${dns.getServers().slice(0, 2).join(', ') || 'default'})`,
    records,
    errors,
  };
}

interface RdapEntity {
  roles?: string[];
  vcardArray?: [string, Array<[string, Record<string, unknown>, string, unknown]>];
}

interface RdapResponseBody {
  ldhName?: string;
  events?: Array<{ eventAction?: string; eventDate?: string }>;
  nameservers?: Array<{ ldhName?: string }>;
  entities?: RdapEntity[];
}

function parseRegistrarName(entities?: RdapEntity[]): string | null {
  if (!Array.isArray(entities)) return null;
  for (const entity of entities) {
    if (!Array.isArray(entity.roles) || !entity.roles.includes('registrar')) continue;
    const vcardEntries = entity.vcardArray?.[1];
    if (!Array.isArray(vcardEntries)) continue;
    const fn = vcardEntries.find((entry) => entry[0] === 'fn');
    if (fn && typeof fn[3] === 'string' && fn[3].trim()) {
      return fn[3].trim().slice(0, 120);
    }
  }
  return null;
}

const verifyRequestSchema = z.object({
  fqdn: z.string().min(4).max(120),
  records: z
    .array(
      z.object({
        id: z.string().min(1).max(128),
        type: z.enum(['A', 'AAAA', 'CNAME', 'MX', 'TXT']),
        name: z.string().min(1).max(63),
        value: z.string().min(1).max(500),
      }),
    )
    .max(50),
});

function buildOpenApiSpec() {
  return {
    openapi: '3.1.0',
    info: {
      title: 'TREVORA DNS Public Inspection API',
      version: '1.0.0',
      description:
        'Live read-only DNS resolution, RDAP domain checking, and record verification endpoints for TREVORA DNS. Experimental TREVORA Name Network data is persisted strictly in Firestore under security rules.',
    },
    servers: [{ url: '/api', description: 'Same-origin API server' }],
    paths: {
      '/health': {
        get: {
          summary: 'Check API server health',
          responses: {
            '200': {
              description: 'Service is running',
            },
          },
        },
      },
      '/dns/lookup': {
        get: {
          summary: 'Run a live public DNS lookup',
          parameters: [
            {
              name: 'name',
              in: 'query',
              required: true,
              schema: { type: 'string', example: 'example.com' },
            },
            {
              name: 'type',
              in: 'query',
              required: false,
              schema: {
                type: 'string',
                enum: ['ALL', 'A', 'AAAA', 'CNAME', 'MX', 'TXT', 'NS'],
                default: 'ALL',
              },
            },
          ],
          responses: {
            '200': { description: 'Live DNS resolution results from public resolvers' },
            '400': { description: 'Invalid domain or record type' },
          },
        },
      },
      '/domains/check': {
        get: {
          summary: 'Check a public domain via RDAP and live DNS',
          parameters: [
            {
              name: 'domain',
              in: 'query',
              required: true,
              schema: { type: 'string', example: 'example.org' },
            },
          ],
          responses: {
            '200': { description: 'RDAP registration status and live DNS summary' },
            '400': { description: 'Invalid public domain format' },
          },
        },
      },
      '/dns/verify': {
        post: {
          summary: 'Verify stored DNS record blueprints against live public DNS',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['fqdn', 'records'],
                  properties: {
                    fqdn: { type: 'string', example: 'example.com' },
                    records: {
                      type: 'array',
                      items: {
                        type: 'object',
                        required: ['id', 'type', 'name', 'value'],
                        properties: {
                          id: { type: 'string' },
                          type: { type: 'string', enum: ['A', 'AAAA', 'CNAME', 'MX', 'TXT'] },
                          name: { type: 'string', example: '@' },
                          value: { type: 'string', example: '93.184.216.34' },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          responses: {
            '200': { description: 'Per-record verification comparison against live DNS' },
            '400': { description: 'Invalid verification payload' },
          },
        },
      },
    },
  };
}

async function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use('/api', rateLimit);

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'trevora-dns-api',
      rdapSource: RDAP_BASE,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/docs/openapi.json', (_req, res) => {
    res.json(buildOpenApiSpec());
  });

  app.get('/api/dns/lookup', async (req, res) => {
    const rawName = typeof req.query.name === 'string' ? req.query.name : '';
    const rawType = typeof req.query.type === 'string' ? req.query.type.toUpperCase() : 'ALL';
    const fqdn = normalizeDomain(rawName);
    const allowedTypes = ['ALL', 'A', 'AAAA', 'CNAME', 'MX', 'TXT', 'NS'] as const;

    if (!isValidPublicDomain(fqdn)) {
      res.status(400).json({
        error: 'Enter a valid public domain name (for example, example.com).',
      });
      return;
    }

    if (!allowedTypes.includes(rawType as (typeof allowedTypes)[number])) {
      res.status(400).json({
        error: 'Record type must be one of ALL, A, AAAA, CNAME, MX, TXT, or NS.',
      });
      return;
    }

    try {
      const result = await performLiveDnsLookup(fqdn, rawType as (typeof allowedTypes)[number]);
      res.json(result);
    } catch {
      res.status(502).json({
        error: 'Live DNS lookup failed due to a resolver error.',
      });
    }
  });

  app.get('/api/domains/check', async (req, res) => {
    const rawDomain = typeof req.query.domain === 'string' ? req.query.domain : '';
    const domain = normalizeDomain(rawDomain);

    if (!isValidPublicDomain(domain)) {
      res.status(400).json({
        error: 'Enter a valid public domain name including its extension (for example, acme.org).',
      });
      return;
    }

    const started = Date.now();
    const rdapUrl = `${RDAP_BASE}/domain/${encodeURIComponent(domain)}`;

    const dnsCheckPromise = performLiveDnsLookup(domain, 'ALL').catch(() => null);

    let rdapStatus: PublicDomainCheckResponse['rdapStatus'] = 'inconclusive';
    let rdapNote = 'Unable to confirm registration status from RDAP right now.';
    let registrar: string | null = null;
    let events: PublicDomainCheckResponse['events'] = [];
    let rdapNameservers: string[] = [];

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);
      const response = await fetch(rdapUrl, {
        headers: {
          Accept: 'application/rdap+json, application/json',
          'User-Agent': 'TREVORA-DNS-Inspector/1.0',
        },
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (response.status === 200) {
        const body = (await response.json()) as RdapResponseBody;
        rdapStatus = 'registered';
        rdapNote = 'Confirmed active registration record returned by public RDAP.';
        registrar = parseRegistrarName(body.entities);
        events = Array.isArray(body.events)
          ? body.events
              .filter((e): e is { eventAction: string; eventDate: string } => Boolean(e.eventAction && e.eventDate))
              .slice(0, 6)
              .map((e) => ({ action: e.eventAction, date: e.eventDate }))
          : [];
        rdapNameservers = Array.isArray(body.nameservers)
          ? body.nameservers
              .map((ns) => (typeof ns.ldhName === 'string' ? ns.ldhName.toLowerCase() : ''))
              .filter(Boolean)
              .slice(0, 10)
          : [];
      } else if (response.status === 404) {
        rdapStatus = 'not_found_in_rdap';
        rdapNote =
          'No RDAP record was returned. This does not guarantee availability — confirm with an ICANN-accredited registrar before purchasing.';
      } else {
        rdapStatus = 'inconclusive';
        rdapNote = `RDAP endpoint returned HTTP ${response.status}. Verify directly with a registrar.`;
      }
    } catch {
      rdapStatus = 'inconclusive';
      rdapNote =
        'RDAP lookup timed out or was unreachable from this runtime. Rely on the live DNS check below or verify with a registrar.';
    }

    const dnsResult = await dnsCheckPromise;
    const dnsNameservers = dnsResult?.records.NS || [];
    const mergedNameservers = Array.from(new Set([...rdapNameservers, ...dnsNameservers])).slice(0, 10);
    const dnsAddresses = [...(dnsResult?.records.A || []), ...(dnsResult?.records.AAAA || [])];
    const dnsResolves =
      dnsAddresses.length > 0 ||
      dnsNameservers.length > 0 ||
      (dnsResult?.records.MX.length || 0) > 0 ||
      (dnsResult?.records.CNAME.length || 0) > 0;

    if (rdapStatus === 'not_found_in_rdap' && dnsResolves) {
      rdapStatus = 'inconclusive';
      rdapNote =
        'RDAP returned 404, yet public DNS records exist for this domain. It is likely registered via a registry not mirrored by RDAP.';
    }

    const payload: PublicDomainCheckResponse = {
      domain,
      scope: 'public-internet-dns',
      rdapStatus,
      rdapSource: RDAP_BASE,
      rdapNote,
      registrar,
      events,
      nameservers: mergedNameservers,
      dnsResolves,
      dnsAddresses,
      checkedAt: new Date().toISOString(),
      durationMs: Date.now() - started,
    };

    res.json(payload);
  });

  app.post('/api/dns/verify', async (req, res) => {
    const parsed = verifyRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid verification request payload.',
      });
      return;
    }

    const fqdn = normalizeDomain(parsed.data.fqdn);
    if (!isValidPublicDomain(fqdn)) {
      res.status(400).json({ error: 'Invalid public domain name.' });
      return;
    }

    const results: DnsVerifyResultItem[] = [];

    for (const rec of parsed.data.records) {
      const cleanHost = rec.name.trim().toLowerCase();
      if (!PATTERNS.recordHost.test(cleanHost) || cleanHost.includes('*')) {
        results.push({
          id: rec.id,
          type: rec.type as DnsRecordType,
          name: rec.name,
          expected: rec.value,
          status: 'error',
          observed: [],
          detail: 'Wildcard records cannot be queried directly; verify a concrete subdomain.',
        });
        continue;
      }

      const targetFqdn = formatRecordFqdn(cleanHost, fqdn);
      const expectedNormalized = rec.value.trim().toLowerCase().replace(/\.$/, '');

      try {
        let observed: string[] = [];
        if (rec.type === 'A') {
          observed = await withTimeout(dns.resolve4(targetFqdn), 4500);
        } else if (rec.type === 'AAAA') {
          observed = await withTimeout(dns.resolve6(targetFqdn), 4500);
        } else if (rec.type === 'CNAME') {
          observed = (await withTimeout(dns.resolveCname(targetFqdn), 4500)).map((v) =>
            v.toLowerCase().replace(/\.$/, ''),
          );
        } else if (rec.type === 'MX') {
          observed = (await withTimeout(dns.resolveMx(targetFqdn), 4500)).map((m) =>
            m.exchange.toLowerCase().replace(/\.$/, ''),
          );
        } else if (rec.type === 'TXT') {
          observed = (await withTimeout(dns.resolveTxt(targetFqdn), 4500)).map((chunks) =>
            chunks.join(''),
          );
        }

        const normalizedObserved = observed.map((v) => v.trim().toLowerCase().replace(/\.$/, ''));
        const matched =
          rec.type === 'TXT'
            ? observed.some((v) => v.trim() === rec.value.trim())
            : normalizedObserved.includes(expectedNormalized);

        if (observed.length === 0) {
          results.push({
            id: rec.id,
            type: rec.type,
            name: rec.name,
            expected: rec.value,
            status: 'not_published',
            observed: [],
            detail: `No ${rec.type} record returned for ${targetFqdn}.`,
          });
        } else if (matched) {
          results.push({
            id: rec.id,
            type: rec.type,
            name: rec.name,
            expected: rec.value,
            status: 'matched',
            observed,
            detail: `Live ${rec.type} response matches expected value.`,
          });
        } else {
          results.push({
            id: rec.id,
            type: rec.type,
            name: rec.name,
            expected: rec.value,
            status: 'mismatch',
            observed,
            detail: `Observed ${observed.length} live ${rec.type} value(s) that differ from expected.`,
          });
        }
      } catch (err) {
        const code = extractDnsErrorCode(err);
        if (code === 'ENODATA' || code === 'ENOTFOUND') {
          results.push({
            id: rec.id,
            type: rec.type,
            name: rec.name,
            expected: rec.value,
            status: 'not_published',
            observed: [],
            detail: `Resolver returned ${code} for ${targetFqdn}.`,
          });
        } else {
          results.push({
            id: rec.id,
            type: rec.type,
            name: rec.name,
            expected: rec.value,
            status: 'error',
            observed: [],
            detail: `Resolver error (${code}) querying ${targetFqdn}.`,
          });
        }
      }
    }

    const matchedCount = results.filter((r) => r.status === 'matched').length;
    const mismatchCount = results.filter((r) => r.status === 'mismatch').length;

    let overallStatus: PublicVerificationStatus = 'unverified';
    if (results.length > 0) {
      if (matchedCount === results.length) overallStatus = 'verified';
      else if (matchedCount > 0) overallStatus = 'partial';
      else if (mismatchCount > 0) overallStatus = 'mismatch';
      else overallStatus = 'unverified';
    }

    const response: DnsVerifyResponse = {
      fqdn,
      scope: 'public-internet-dns',
      overallStatus,
      checkedAt: new Date().toISOString(),
      results,
    };

    res.json(response);
  });

  // Unknown API route handler
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Dev Vite middleware vs production static serve
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname);
    const clientDir = distDir.endsWith('dist') ? distDir : path.resolve(__dirname, 'dist');
    app.use(express.static(clientDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(clientDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TREVORA DNS server listening on http://localhost:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start TREVORA DNS server:', err);
  process.exit(1);
});
