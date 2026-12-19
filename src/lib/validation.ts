import type { DnsRecordType } from '../types/dns';

/**
 * Shared validation constants synchronized verbatim with firebase-blueprint.json
 * and firestore.rules.
 */
export const VALIDATION_LIMITS = {
  idMax: 128,
  displayNameMax: 80,
  emailMax: 160,
  photoUrlMax: 512,
  labelMin: 2,
  labelMax: 48,
  tldMin: 2,
  tldMax: 24,
  fqdnMax: 120,
  descriptionMax: 280,
  registrarNoteMax: 120,
  recordNameMax: 63,
  recordValueMax: 500,
  recordCommentMax: 160,
  maxRecordsPerZone: 100,
  ttlMin: 60,
  ttlMax: 86400,
  priorityMin: 0,
  priorityMax: 65535,
  maxNameservers: 10,
} as const;

export const PATTERNS = {
  id: /^[a-zA-Z0-9_-]+$/,
  expLabel: /^[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])?$/,
  tld: /^[a-z]{2,24}$/,
  publicDomain: /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/,
  recordHost: /^(@|\*|(?:\*\.)?[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?(?:\.[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?)*)$/,
  ipv4: /^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/,
  ipv6: /^(?:[0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}$|^::(?:[0-9a-fA-F]{1,4}:){0,6}[0-9a-fA-F]{1,4}$|^(?:[0-9a-fA-F]{1,4}:){1,7}:$|^([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}$|^([0-9a-fA-F]{1,4}:){1,5}(?::[0-9a-fA-F]{1,4}){1,2}$|^([0-9a-fA-F]{1,4}:){1,4}(?::[0-9a-fA-F]{1,4}){1,3}$|^([0-9a-fA-F]{1,4}:){1,3}(?::[0-9a-fA-F]{1,4}){1,4}$|^([0-9a-fA-F]{1,4}:){1,2}(?::[0-9a-fA-F]{1,4}){1,5}$|^[0-9a-fA-F]{1,4}:(?::[0-9a-fA-F]{1,4}){1,6}$/,
  hostnameTarget: /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}\.?$/i,
} as const;

export const ALLOWED_EXPERIMENTAL_TLDS = ['trevora', 'tvr', 'netlab', 'localmesh'] as const;

export const DEFAULT_NAMESPACES = [
  {
    id: 'trevora',
    tld: 'trevora',
    label: '.trevora',
    description: 'Primary experimental namespace inside TREVORA Name Network.',
    enabled: true,
    maxLabelLength: 48,
  },
  {
    id: 'tvr',
    tld: 'tvr',
    label: '.tvr',
    description: 'Short experimental alias namespace for testing and prototyping.',
    enabled: true,
    maxLabelLength: 32,
  },
  {
    id: 'netlab',
    tld: 'netlab',
    label: '.netlab',
    description: 'Sandbox namespace for DNS record modeling and lab resolution.',
    enabled: true,
    maxLabelLength: 48,
  },
  {
    id: 'localmesh',
    tld: 'localmesh',
    label: '.localmesh',
    description: 'Experimental namespace for internal service mesh naming.',
    enabled: true,
    maxLabelLength: 48,
  },
] as const;

export function normalizeDomain(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
    .replace(/\.+$/, '');
}

export function makeExpNameId(label: string, tld: string): string {
  return `${label.trim().toLowerCase()}__${tld.trim().toLowerCase()}`;
}

export function makePublicDomainId(fqdn: string): string {
  return normalizeDomain(fqdn).replace(/\./g, '__');
}

export function sanitizeId(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-')
    .slice(0, VALIDATION_LIMITS.idMax);
}

export function isValidPublicDomain(domain: string): boolean {
  const normalized = normalizeDomain(domain);
  return PATTERNS.publicDomain.test(normalized);
}

export function isValidExpLabel(label: string): boolean {
  const clean = label.trim().toLowerCase();
  return (
    clean.length >= VALIDATION_LIMITS.labelMin &&
    clean.length <= VALIDATION_LIMITS.labelMax &&
    PATTERNS.expLabel.test(clean)
  );
}

export function validateDnsRecordInput(input: {
  type: DnsRecordType;
  name: string;
  value: string;
  ttl: number;
  priority: number;
  comment: string;
}): string | null {
  const host = input.name.trim().toLowerCase();
  const value = input.value.trim();

  if (!host || host.length > VALIDATION_LIMITS.recordNameMax || !PATTERNS.recordHost.test(host)) {
    return 'Host must be "@", "*", or a valid subdomain label (letters, digits, hyphens, dots).';
  }
  if (!value || value.length > VALIDATION_LIMITS.recordValueMax) {
    return `Record value is required and must be at most ${VALIDATION_LIMITS.recordValueMax} characters.`;
  }
  if (!Number.isInteger(input.ttl) || input.ttl < VALIDATION_LIMITS.ttlMin || input.ttl > VALIDATION_LIMITS.ttlMax) {
    return `TTL must be an integer between ${VALIDATION_LIMITS.ttlMin} and ${VALIDATION_LIMITS.ttlMax} seconds.`;
  }
  if (input.comment.length > VALIDATION_LIMITS.recordCommentMax) {
    return `Comment must be at most ${VALIDATION_LIMITS.recordCommentMax} characters.`;
  }

  switch (input.type) {
    case 'A':
      if (!PATTERNS.ipv4.test(value)) {
        return 'A record value must be a valid IPv4 address (for example, 203.0.113.10).';
      }
      break;
    case 'AAAA':
      if (!PATTERNS.ipv6.test(value)) {
        return 'AAAA record value must be a valid IPv6 address (for example, 2001:db8::10).';
      }
      break;
    case 'CNAME':
      if (!PATTERNS.hostnameTarget.test(value)) {
        return 'CNAME target must be a fully qualified hostname (for example, app.example.com).';
      }
      break;
    case 'MX':
      if (!PATTERNS.hostnameTarget.test(value)) {
        return 'MX target must be a fully qualified mail server hostname (for example, mail.example.com).';
      }
      if (
        !Number.isInteger(input.priority) ||
        input.priority < VALIDATION_LIMITS.priorityMin ||
        input.priority > VALIDATION_LIMITS.priorityMax
      ) {
        return `MX priority must be an integer between ${VALIDATION_LIMITS.priorityMin} and ${VALIDATION_LIMITS.priorityMax}.`;
      }
      break;
    case 'TXT':
      if (value.length < 1) {
        return 'TXT record value cannot be empty.';
      }
      break;
    default:
      return 'Unsupported DNS record type.';
  }
  return null;
}

export function formatRecordFqdn(host: string, zoneFqdn: string): string {
  const cleanHost = host.trim().toLowerCase();
  const cleanZone = normalizeDomain(zoneFqdn);
  if (!cleanHost || cleanHost === '@') return cleanZone;
  return `${cleanHost}.${cleanZone}`;
}

export function generateBindZoneFile(
  zoneFqdn: string,
  records: Array<{ type: DnsRecordType; name: string; value: string; ttl: number; priority: number }>,
  isExperimental: boolean,
): string {
  const now = new Date();
  const serial = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, '0')}${String(
    now.getUTCDate(),
  ).padStart(2, '0')}01`;
  const lines = [
    `; Zone export generated by TREVORA DNS (${now.toISOString()})`,
    isExperimental
      ? `; SCOPE: EXPERIMENTAL TREVORA NAME NETWORK (NOT A GLOBAL ICANN DNS ZONE)`
      : `; SCOPE: PUBLIC INTERNET DNS BLUEPRINT (IMPORT AT YOUR AUTHORITATIVE DNS HOST)`,
    `$ORIGIN ${zoneFqdn}.`,
    `$TTL 3600`,
    `@ IN SOA ns1.trevora-dns.local. hostmaster.${zoneFqdn}. (${serial} 3600 900 1209600 300)`,
    '',
  ];
  for (const rec of records) {
    const hostCol = (rec.name || '@').padEnd(20, ' ');
    const ttlCol = String(rec.ttl || 3600).padEnd(8, ' ');
    if (rec.type === 'MX') {
      const target = rec.value.endsWith('.') ? rec.value : `${rec.value}.`;
      lines.push(`${hostCol} ${ttlCol} IN MX    ${rec.priority} ${target}`);
    } else if (rec.type === 'CNAME') {
      const target = rec.value.endsWith('.') ? rec.value : `${rec.value}.`;
      lines.push(`${hostCol} ${ttlCol} IN CNAME ${target}`);
    } else if (rec.type === 'TXT') {
      const escaped = rec.value.replace(/"/g, '\\"');
      lines.push(`${hostCol} ${ttlCol} IN TXT   "${escaped}"`);
    } else {
      lines.push(`${hostCol} ${ttlCol} IN ${rec.type.padEnd(5, ' ')} ${rec.value}`);
    }
  }
  return lines.join('\n') + '\n';
}

export function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
