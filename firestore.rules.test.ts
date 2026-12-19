/**
 * Firestore security rules verification spec covering the Dirty Dozen payloads
 * documented in security_spec.md. Designed to run against the Firebase Local
 * Emulator Suite with @firebase/rules-unit-testing.
 */
export const dirtyDozenCases = [
  { id: 1, name: 'Identity Spoofing on expNames create', path: 'expNames/acme__trevora', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Privilege Escalation role=admin on users create', path: 'users/attacker', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Role Tampering on users update', path: 'users/member1', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Shadow ghost field isVerified=true', path: 'expNames/acme__trevora', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Unverified email spoofing admin', path: 'users', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Cross-user subcollection record create', path: 'expNames/usera__trevora/records/r1', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Cross-user PII profile get', path: 'users/usera', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Unscoped list query on publicDomains', path: 'publicDomains', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Oversized 1500-char document ID poisoning', path: `expNames/${'a'.repeat(1500)}`, expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Invalid DNS record type and negative TTL', path: 'expNames/usera__trevora/records/bad', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Forged client createdAt timestamp', path: 'expNames/ts__trevora', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Audit log update/delete immutability violation', path: 'auditLogs/log1', expected: 'PERMISSION_DENIED' },
] as const;
