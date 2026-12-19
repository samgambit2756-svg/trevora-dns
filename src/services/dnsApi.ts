import type {
  DnsRecordType,
  DnsVerifyResponse,
  LiveDnsLookupResponse,
  PublicDomainCheckResponse,
} from '../types/dns';

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || `Request failed with HTTP ${res.status}.`);
  }
  return data;
}

export async function lookupLiveDns(
  name: string,
  type: 'ALL' | 'A' | 'AAAA' | 'CNAME' | 'MX' | 'TXT' | 'NS' = 'ALL',
): Promise<LiveDnsLookupResponse> {
  const params = new URLSearchParams({ name, type });
  const res = await fetch(`/api/dns/lookup?${params.toString()}`);
  return parseJsonOrThrow<LiveDnsLookupResponse>(res);
}

export async function checkPublicDomain(domain: string): Promise<PublicDomainCheckResponse> {
  const params = new URLSearchParams({ domain });
  const res = await fetch(`/api/domains/check?${params.toString()}`);
  return parseJsonOrThrow<PublicDomainCheckResponse>(res);
}

export async function verifyPublicDnsRecords(
  fqdn: string,
  records: Array<{ id: string; type: DnsRecordType; name: string; value: string }>,
): Promise<DnsVerifyResponse> {
  const res = await fetch('/api/dns/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fqdn, records }),
  });
  return parseJsonOrThrow<DnsVerifyResponse>(res);
}

export async function fetchOpenApiSpec(): Promise<Record<string, unknown>> {
  const res = await fetch('/api/docs/openapi.json');
  return parseJsonOrThrow<Record<string, unknown>>(res);
}
