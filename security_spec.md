# Security Specification & Payload-First TDD (`CareerPilot X`)

## 1. Core Data Invariants
1. **Zero Self-Verification**: A candidate (`request.auth.uid == ownerId`) can create a credential ONLY with `verificationStatus` in `['draft', 'pending_review']`, empty `reviewerId`, empty `verificationSeal`, and all `checklist` booleans set to `false`. Candidates can NEVER transition a credential to `'under_review'`, `'verified'`, or `'rejected'`.
2. **Verified Credential Immutability**: Once a credential reaches `'verified'` or `'rejected'`, the candidate CANNOT mutate any field on it (blocking post-approval bait-and-switch resume edits). Only an authorized Verifier (`isAdmin()`) can audit or revert status.
3. **Master Gate on Audit Logs**: Entries in `/credentials/{credentialId}/auditLogs/{logId}` MUST verify via `get()` that the parent `/credentials/{credentialId}` exists and that the actor is either the parent's `ownerId` (only for candidate actions `'created'`, `'updated_draft'`, `'submitted'`) or `isAdmin()` (for verifier actions). Audit logs are strictly append-only (`update` and `delete` are forbidden for everyone).
4. **PII Isolation & Query Enforcement**: `/users/{userId}/private/{docId}` is readable and writable strictly by the owner (`request.auth.uid == userId`) or `isAdmin()`. `/credentials` `list` queries MUST enforce `resource.data.ownerId == request.auth.uid || isAdmin()`.
5. **Email Verification Enforcement**: All writes require `request.auth.token.email_verified == true`.
6. **Temporal Integrity & Path ID Guard**: Every `create` requires `createdAt == request.time && updatedAt == request.time`. Every `update` requires `updatedAt == request.time` and immutable `createdAt`, `ownerId`, `id`. All path IDs match `^[a-zA-Z0-9_\-]+$` and length `<= 128`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Self-Verification Bypass on Create**: Candidate submits `verificationStatus: 'verified'` and `verificationSeal: 'CPX-FAKE'` on create -> `PERMISSION_DENIED`.
2. **Self-Verification Escalation on Update**: Candidate updates own `pending_review` credential setting `verificationStatus: 'verified'` -> `PERMISSION_DENIED`.
3. **Post-Approval Bait-and-Switch**: Candidate updates `title` or `highlights` on an already `verified` credential -> `PERMISSION_DENIED`.
4. **Ghost Field / Shadow Update**: Candidate includes an undeclared key `isTrusted: true` on create or update -> `PERMISSION_DENIED`.
5. **Identity Spoofing**: User A creates a credential with `ownerId: 'user_B'` -> `PERMISSION_DENIED`.
6. **Privilege Escalation**: Non-admin user writes to `/admins/{theirUid}` -> `PERMISSION_DENIED`.
7. **Unverified Email Spoof**: User with `email_verified: false` attempts to create a credential or pose as bootstrapped admin -> `PERMISSION_DENIED`.
8. **ID Poisoning**: Creating `/credentials/` with a 200-char or slash-injected ID -> `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: Creating a credential with a backdated `createdAt` instead of `request.time` -> `PERMISSION_DENIED`.
10. **Audit Log Tampering**: Candidate tries to `update` or `delete` an entry in `/credentials/{id}/auditLogs/{logId}` or forge a `'verified'` audit log -> `PERMISSION_DENIED`.
11. **Array Exhaustion (Denial of Wallet)**: Candidate submits 50 items in `highlights` or `techStack` -> `PERMISSION_DENIED`.
12. **Blanket Query Scraping**: Candidate executes an unfiltered `list` on `/credentials` without `where('ownerId', '==', uid)` -> `PERMISSION_DENIED`.
