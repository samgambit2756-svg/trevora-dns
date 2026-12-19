# TREVORA DNS Security Specification (Phase 0)

## 1. Data Invariants
1. **Identity & PII Isolation**: `users/{userId}` holds private email addresses and is readable strictly by the owning user or a verified administrator.
2. **No Self-Escalation**: Standard users can only create their own `users/{userId}` document with `role: "member"` and can never alter `role` or write to `admins/{adminId}`.
3. **Experimental Namespace Uniqueness**: Every `expNames/{nameId}` uses deterministic document ID `<label>__<tld>` so duplicate claims fail atomically. Only verified owners or admins may list, modify, or delete records.
4. **Master Gate Relational Sync**: Every document inside `/expNames/{nameId}/records/{recordId}` and `/publicDomains/{domainId}/records/{recordId}` inherits read/write authorization directly from its parent document's `ownerId` (or admin status).
5. **Immutable Audit Trail**: `auditLogs/{logId}` entries are strictly append-only (`update` and `delete` denied), bound to `actorId == request.auth.uid`, and require `createdAt == request.time`.
6. **Public Domain Scope Honesty**: Records under `publicDomains` only store user-authored DNS blueprints and live verification results from public DNS; `verificationStatus` never alters global ICANN registration.

## 2. The Dirty Dozen Adversarial Payloads
1. **Identity Spoofing on ExpName Create**: `{ id: "acme__trevora", label: "acme", tld: "trevora", fqdn: "acme.trevora", ownerId: "victim-uid", ownerDisplay: "Spoof", status: "active", description: "", recordCount: 0, createdAt: serverTime, updatedAt: serverTime }`
2. **Privilege Escalation on Profile Create**: `{ uid: "attacker", email: "a@example.com", displayName: "A", photoURL: "", role: "admin", createdAt: serverTime, updatedAt: serverTime }`
3. **Role Tampering on Profile Update**: `{ role: "admin", updatedAt: serverTime }`
4. **Shadow Ghost Field Injection**: `{ id: "acme__trevora", ..., isVerified: true }`
5. **Unverified Admin Email Spoof**: Auth token `{ email: "slawrance78@gmail.com", email_verified: false }` attempting `list /users`.
6. **Cross-User Record Read/Write**: User B attempting `create` on `/expNames/userA_name__trevora/records/rec1`.
7. **PII Leak Attempt**: User B attempting `get /users/userA`.
8. **Blanket List Query Scraping**: User B attempting un-scoped `list /publicDomains` or `list /expNames`.
9. **Resource Poisoning via Oversized ID**: Document ID of 1,500 characters (`"a".repeat(1500)`).
10. **Value Poisoning on Record TTL/Type**: `{ type: "INVALID", name: "@", value: "x".repeat(5000), ttl: -10, priority: 0, comment: "" }`.
11. **Temporal Forgery**: `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
12. **Audit Log Tampering**: Authenticated user attempting `update` or `delete` on `/auditLogs/log1`.
