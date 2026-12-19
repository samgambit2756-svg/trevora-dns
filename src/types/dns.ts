export type DnsRecordType = 'A' | 'AAAA' | 'CNAME' | 'MX' | 'TXT';

export type UserRole = 'member' | 'admin';

export type ExperimentalNameStatus = 'active' | 'suspended' | 'reserved';

export type PublicVerificationStatus =
  | 'unverified'
  | 'verified'
  | 'partial'
  | 'mismatch';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  role: UserRole;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ExperimentalNamespace {
  id: string;
  tld: string;
  label: string;
  description: string;
  enabled: boolean;
  maxLabelLength: number;
  createdAt?: unknown;
}

export interface ExperimentalName {
  id: string;
  label: string;
  tld: string;
  fqdn: string;
  ownerId: string;
  ownerDisplay: string;
  status: ExperimentalNameStatus;
  description: string;
  recordCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ManagedPublicDomain {
  id: string;
  fqdn: string;
  ownerId: string;
  registrarNote: string;
  verificationStatus: PublicVerificationStatus;
  lastCheckedAt: string;
  nameservers: string[];
  recordCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DnsRecordItem {
  id: string;
  type: DnsRecordType;
  name: string;
  value: string;
  ttl: number;
  priority: number;
  comment: string;
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AuditLogEntry {
  id: string;
  actorId: string;
  actorLabel: string;
  action: string;
  targetType: 'expName' | 'publicDomain' | 'record' | 'namespace' | 'user';
  targetId: string;
  summary: string;
  createdAt?: unknown;
}

export interface LiveDnsLookupResponse {
  query: string;
  scope: 'public-internet-dns';
  type: string;
  checkedAt: string;
  durationMs: number;
  resolver: string;
  records: {
    A: string[];
    AAAA: string[];
    CNAME: string[];
    MX: Array<{ exchange: string; priority: number }>;
    TXT: string[];
    NS: string[];
  };
  errors: Record<string, string>;
}

export interface PublicDomainCheckResponse {
  domain: string;
  scope: 'public-internet-dns';
  rdapStatus: 'registered' | 'not_found_in_rdap' | 'inconclusive';
  rdapSource: string;
  rdapNote: string;
  registrar: string | null;
  events: Array<{ action: string; date: string }>;
  nameservers: string[];
  dnsResolves: boolean;
  dnsAddresses: string[];
  checkedAt: string;
  durationMs: number;
}

export interface DnsVerifyResultItem {
  id: string;
  type: DnsRecordType;
  name: string;
  expected: string;
  status: 'matched' | 'mismatch' | 'not_published' | 'error';
  observed: string[];
  detail: string;
}

export interface DnsVerifyResponse {
  fqdn: string;
  scope: 'public-internet-dns';
  overallStatus: PublicVerificationStatus;
  checkedAt: string;
  results: DnsVerifyResultItem[];
}
